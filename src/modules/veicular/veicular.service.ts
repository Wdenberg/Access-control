import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import sharp from "sharp";
import { requirePermission, type AuthUser } from "@/lib/auth/middleware";
import { config } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { placaSchema } from "@/modules/veiculos/veiculo.schema";
import { eventoVeicularSchema, filtrosSchema, leituraSchema } from "./veicular.schema";

const gestao = "gerenciar_contas_permissoes_pontos_dispositivos";
const painel = "acessar_painel_e_historico";
const repeticao = "Tag já autorizada nesta janela";
const janelaMs = 5_000; // Parâmetro de bancada a medir por modelo.
type Tx = Prisma.TransactionClient;

function podeVerFoto(usuario: AuthUser | null) {
  return !!usuario?.permissoes.includes(painel) && usuario.permissoes.some(p =>
    p === gestao || p === "cadastrar_moradores_visitantes_prestadores");
}

async function prepararFoto(valor: string) {
  const bytes = Buffer.from(valor, "base64");
  const limite = Math.min(config.MAX_UPLOAD_SIZE, 1_000_000);
  if (bytes.length > limite || bytes.toString("base64") !== valor ||
      bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) return null;
  try {
    // Decodifica a imagem completa e remove os metadados antes de persistir.
    const jpeg = await sharp(bytes, { limitInputPixels: 4096 ** 2, failOn: "warning" })
      .rotate().resize(1920, 1080, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 90 }).toBuffer();
    return jpeg.length <= limite ? jpeg : null;
  } catch {
    return null;
  }
}

const campos = {
  id: true, dispositivoId: true, pontoId: true, ponto: { select: { nome: true } },
  faixa: true, sentido: true, simulado: true, origemEm: true, recebidoEm: true,
  tipo: true, placa: true, resultado: true, parId: true, foto: { select: { leituraId: true } },
  veiculo: { select: { proprietario: { select: {
    nome: true, unidade: { select: { bloco: true, apartamento: true } },
  } } } },
  acesso: { select: { resultado: true, motivo: true, comando: { select: { id: true } } } },
} satisfies Prisma.LeituraVeicularSelect;

function apresentar(registro: Prisma.LeituraVeicularGetPayload<{ select: typeof campos }>, usuario: AuthUser | null) {
  const { veiculo, acesso, foto, ponto, origemEm, recebidoEm, ...leitura } = registro;
  const morador = veiculo?.proprietario;
  return eventoVeicularSchema.parse({
    ...leitura, ponto: ponto.nome, origemEm: origemEm.toISOString(), recebidoEm: recebidoEm.toISOString(),
    nome: morador?.nome ?? null, bloco: morador?.unidade?.bloco ?? null,
    apartamento: morador?.unidade?.apartamento ?? null, foto: !!foto && podeVerFoto(usuario),
    decisao: acesso?.resultado ?? null, motivo: acesso?.motivo ?? null, comandoId: acesso?.comando?.id ?? null,
  });
}

export async function listarEventos(filtros: unknown, usuario: AuthUser) {
  const erro = requirePermission(usuario, painel);
  if (erro) return erro;
  const parsed = filtrosSchema.safeParse(filtros);
  if (!parsed.success) return { error: "Filtros inválidos", status: 422 };
  const { pontoId, sentido, inicio, fim, take, cursor } = parsed.data;
  const linhas = await prisma.leituraVeicular.findMany({
    where: { pontoId, sentido, origemEm: {
      gte: inicio ? new Date(inicio) : undefined, lte: fim ? new Date(fim) : undefined,
    } },
    take: take + 1, cursor: cursor ? { id: cursor } : undefined, skip: cursor ? 1 : 0,
    orderBy: [{ recebidoEm: "desc" }, { id: "desc" }], select: campos,
  });
  const eventos = linhas.slice(0, take).map(linha => apresentar(linha, usuario));
  return { eventos, nextCursor: linhas.length > take ? eventos.at(-1)!.id : null };
}

export async function fotoVeicular(id: string, usuario: AuthUser) {
  if (!podeVerFoto(usuario)) return { error: "Permissão insuficiente", status: 403 };
  const foto = await prisma.fotoVeicular.findUnique({ where: { leituraId: id } });
  if (!foto) return { error: "Foto não encontrada", status: 404 };
  return { foto: foto.jpeg };
}

async function identificarTag(tx: Tx, valor: string) {
  // Uma revogação ou mudança de unidade não pode intercalar a validação e a intenção.
  const [tag] = await tx.$queryRaw<{
    id: string; ativa: boolean; veiculoId: string; placa: string; veiculoAtivo: boolean;
    pessoaId: string; moradorAtivo: boolean; unidadeId: string | null;
  }[]> `
    SELECT t.id, t.ativa, t."veiculoId", v.placa, v.ativo AS "veiculoAtivo",
      p.id AS "pessoaId", (p.ativo AND p.tipo = 'MORADOR') AS "moradorAtivo",
      CASE WHEN p."unidadeId" = v."unidadeId" THEN p."unidadeId" END AS "unidadeId"
    FROM tags_veiculo t JOIN veiculos v ON v.id = t."veiculoId"
    JOIN pessoas p ON p.id = v."proprietarioId"
    WHERE t.tag = ${valor} FOR SHARE`;
  if (!tag) return { tag: null, motivo: "Tag desconhecida" };
  if (!tag.ativa) return { tag, motivo: "Tag revogada" };
  if (!tag.veiculoAtivo) return { tag, motivo: "Veículo inativo" };
  if (!tag.moradorAtivo) return { tag, motivo: "Proprietário inelegível" };
  const [unidade] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM unidades WHERE id = ${tag.unidadeId} AND ativa FOR SHARE`;
  return { tag, motivo: unidade ? null : "Veículo sem vínculo com a unidade ativa do morador" };
}

type Faixa = { pontoId: string; faixa: string; simulado: boolean; sentido: "ENTRADA" | "SAIDA" };

function janela(faixa: Faixa, horario: Date) {
  return { ...faixa, origemEm: {
    gte: new Date(horario.getTime() - janelaMs),
    lte: new Date(horario.getTime() + janelaMs),
  } };
}

// Só duas identidades conhecidas podem formar um par. Diante de vários
// candidatos não atribuir uma placa ao primeiro veículo da fila.
async function procurarPar(tx: Tx, faixa: Faixa, horario: Date, tipo: "TAG" | "PLACA") {
  const candidatas = await tx.leituraVeicular.findMany({
    where: {
      ...janela(faixa, horario), tipo: tipo === "TAG" ? "PLACA" : "TAG", resultado: "OBSERVADO",
      // A decisão autorizada tem motivo nulo. NOT isolado também excluiria esses acessos.
      OR: [{ acesso: null }, { acesso: { motivo: null } }, { acesso: { motivo: { not: repeticao } } }],
    },
    select: { id: true, veiculoId: true }, take: 2,
  });
  return candidatas.length === 1 ? candidatas[0] : undefined;
}

export async function registrarLeitura(dispositivoId: string, dados: unknown, usuario: AuthUser | null) {
  if (usuario) {
    const erro = requirePermission(usuario, gestao);
    if (erro) return erro;
  }
  const parsed = leituraSchema.safeParse(dados);
  if (!parsed.success) return { error: "Leitura veicular inválida", status: 422 };
  const leitura = parsed.data;
  const recebidoEm = new Date();
  const origemEm = new Date(leitura.origemEm);
  const simulado = usuario !== null;
  const chave = { dispositivoId, simulado, eventoId: leitura.eventoId };
  const foto = "fotoBase64" in leitura && leitura.fotoBase64 ? await prepararFoto(leitura.fotoBase64) : undefined;
  if (foto === null) return { error: "Foto JPEG inválida ou acima do limite", status: 422 };

  return prisma.$transaction(async tx => {
    // Mesma ordem da configuração. O ponto serializa inclusive a câmera e a antena concorrentes.
    await tx.$queryRaw`SELECT id FROM dispositivos WHERE id = ${dispositivoId} FOR UPDATE`;
    const dispositivo = await tx.dispositivo.findUnique({ where: { id: dispositivoId } });
    if (!dispositivo) return { error: "Dispositivo não encontrado", status: 404 };
    const tipo = "tag" in leitura ? "TAG" : "PLACA";
    if (tipo === "TAG" ? !["IDUHF", "IDUHF_LITE"].includes(dispositivo.tipo) : dispositivo.tipo !== "HIKVISION_LPR") {
      return { error: "Modelo incompatível com a leitura", status: 422 };
    }
    const anterior = await tx.leituraVeicular.findUnique({
      where: { dispositivoId_simulado_eventoId: chave }, select: campos,
    });
    if (anterior) return { evento: apresentar(anterior, usuario), repetido: true };

    const { pontoId, faixa } = dispositivo;
    await tx.$queryRaw`SELECT id FROM pontos WHERE id = ${pontoId} FOR UPDATE`;
    const ponto = await tx.ponto.findUniqueOrThrow({ where: { id: pontoId } });
    if (!dispositivo.ativo || !ponto.ativo) return { error: "Dispositivo ou ponto inativo", status: 409 };
    if (ponto.tipo !== "ENTRADA_VEICULAR" && ponto.tipo !== "SAIDA_VEICULAR") {
      return { error: "Ponto sem sentido veicular definido", status: 409 };
    }
    const local: Faixa = { pontoId, faixa, simulado, sentido: ponto.tipo === "ENTRADA_VEICULAR" ? "ENTRADA" : "SAIDA" };
    const id = randomUUID();
    let tagId: string | null = null;
    let veiculoId: string | null = null;
    let placa: string | null = null;
    let motivo: string | null = null;
    if ("tag" in leitura) {
      const identificacao = await identificarTag(tx, leitura.tag);
      const { tag } = identificacao;
      tagId = tag?.id ?? null;
      veiculoId = tag?.veiculoId ?? null;
      placa = tag?.placa ?? null;
      motivo = identificacao.motivo;
      if (!motivo && !dispositivo.responsavelAcionamento) motivo = "Antena sem autorização de acionamento";
      if (!motivo && await tx.leituraVeicular.findFirst({
        where: { ...janela(local, origemEm), tagId, acesso: { resultado: "AUTORIZADO" } }, select: { id: true },
      })) motivo = repeticao;
      await tx.acesso.create({ data: {
        id, dispositivoId, pontoId, simulado, eventoExterno: leitura.eventoId, tipo: "TAG", sentido: local.sentido,
        horarioOrigem: origemEm, horarioRecebimento: recebidoEm, processadoEm: new Date(),
        veiculoId, pessoaId: tag?.pessoaId, motivo, resultado: motivo ? "NEGADO" : "AUTORIZADO",
        comando: motivo ? undefined : { create: {} },
      } });
    } else {
      const ocr = placaSchema.safeParse(leitura.placa);
      if (ocr.success) {
        placa = ocr.data;
        const veiculo = await tx.veiculo.findUnique({ where: { placa }, select: { id: true } });
        veiculoId = veiculo?.id ?? null;
      }
    }

    const par = veiculoId && motivo !== repeticao ? await procurarPar(tx, local, origemEm, tipo) : undefined;
    const resultado = par ? (par.veiculoId === veiculoId ? "CORRELACIONADO" : "DIVERGENCIA")
      : veiculoId ? "OBSERVADO" : tipo === "PLACA" && !placa ? "FALHA_OCR" : "NAO_CADASTRADO";
    const registro = await tx.leituraVeicular.create({
      data: {
        ...chave, ...local, id, tipo, origemEm, recebidoEm, placa, veiculoId, tagId,
        acessoId: tipo === "TAG" ? id : null, resultado, parId: par?.id,
        foto: foto ? { create: { jpeg: foto } } : undefined,
      }, select: campos,
    });
    if (par) {
      await tx.leituraVeicular.update({ where: { id: par.id }, data: { resultado, parId: id } });
    }
    await tx.dispositivo.update({ where: { id: dispositivoId }, data: simulado ?
      { ultimaAtividadeSimulada: new Date(), estadoComunicacaoSimulada: "ONLINE" } : { ultimaComunicacao: new Date() } });
    await tx.auditoria.create({ data: {
      usuarioId: usuario?.usuarioId, entidade: "leituras_veiculares", entidadeId: id, acao: "LEITURA_VEICULAR",
      depois: { ...local, dispositivoId, tipo, resultado, parId: registro.parId, veiculoId, tagId,
        decisao: registro.acesso?.resultado ?? null, motivo, comandoId: registro.acesso?.comando?.id ?? null },
    } });
    return { evento: apresentar(registro, usuario), repetido: false };
  });
}
