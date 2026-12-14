import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission, type AuthUser } from "@/lib/auth/middleware";
import {
  atualizarDispositivoSchema, atualizarPontoSchema, dispositivoSchema, eventoSimuladoSchema,
  pontoSchema, testeConexaoSchema,
} from "./dispositivo.schema";
import { interpretarEventoSimulado, testarAdaptadorSimulado } from "./adaptador-simulado";

const gerenciar = "gerenciar_contas_permissoes_pontos_dispositivos";

const camposPonto = {
  id: true, codigo: true, nome: true, tipo: true, enderecoIp: true, porta: true, ativo: true,
} as const;
const camposDispositivo = {
  id: true, pontoId: true, tipo: true, modelo: true, faixa: true, firmware: true, numeroSerie: true,
  macAddress: true, ativo: true, ultimaComunicacao: true, responsavelAcionamento: true,
  ultimaAtividadeSimulada: true, estadoComunicacaoSimulada: true,
} as const;

type Tx = Prisma.TransactionClient;

function auditar(tx: Tx, usuario: AuthUser, acao: string, entidade: string, entidadeId: string, depois?: Prisma.InputJsonObject) {
  return tx.auditoria.create({ data: { usuarioId: usuario.usuarioId, acao, entidade, entidadeId, depois } });
}

async function comUnicidade<T>(executar: () => Promise<T>, mensagem: string) {
  try {
    return await executar();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: mensagem, status: 409 } as const;
    }
    throw error;
  }
}

async function obterPonto(tx: Tx, id: string) {
  // Impede que o vínculo ou a atividade seja aceito enquanto o ponto é desativado.
  await tx.$queryRaw`SELECT id FROM pontos WHERE id = ${id} FOR SHARE`;
  return tx.ponto.findUnique({ where: { id }, select: camposPonto });
}

async function obterDispositivo(tx: Tx, id: string) {
  // Os fluxos de alteração e recepção usam sempre a ordem dispositivo -> ponto.
  await tx.$queryRaw`SELECT id FROM dispositivos WHERE id = ${id} FOR UPDATE`;
  return tx.dispositivo.findUnique({ where: { id }, select: camposDispositivo });
}

type Pagina = { cursor?: string; take?: number; usuario: AuthUser };

export async function listarPontos({ cursor, take = 20, usuario }: Pagina) {
  if (!usuario.permissoes.includes(gerenciar)) {
    const perm = requirePermission(usuario, "acessar_painel_e_historico");
    if (perm) return perm;
  }

  const registros = await prisma.ponto.findMany({
    take: take + 1, cursor: cursor ? { id: cursor } : undefined, skip: cursor ? 1 : 0,
    select: {
      ...camposPonto,
      dispositivos: {
        where: { ativo: true }, orderBy: { id: "asc" },
        select: { id: true, tipo: true, modelo: true, firmware: true, ultimaComunicacao: true },
      },
    },
    orderBy: [{ nome: "asc" }, { id: "asc" }],
  });
  const pontos = registros.slice(0, take);
  return { pontos, total: pontos.length, nextCursor: registros.length > take ? pontos.at(-1)?.id : undefined };
}

export async function listarDispositivos({ cursor, take = 20, usuario }: Pagina) {
  const perm = requirePermission(usuario, gerenciar);
  if (perm) return perm;
  const registros = await prisma.dispositivo.findMany({
    take: take + 1, cursor: cursor ? { id: cursor } : undefined, skip: cursor ? 1 : 0,
    select: camposDispositivo, orderBy: [{ tipo: "asc" }, { id: "asc" }],
  });
  const dispositivos = registros.slice(0, take);
  return { dispositivos, total: dispositivos.length, nextCursor: registros.length > take ? dispositivos.at(-1)?.id : undefined };
}

export async function criarPonto(dados: unknown, usuario: AuthUser) {
  const perm = requirePermission(usuario, gerenciar);
  if (perm) return perm;
  const parsed = pontoSchema.safeParse(dados);
  if (!parsed.success) return { error: "Dados de ponto inválidos", status: 422 };

  return comUnicidade(() => prisma.$transaction(async (tx) => {
    const ponto = await tx.ponto.create({ data: parsed.data, select: camposPonto });
    await auditar(tx, usuario, "PONTO_CRIADO", "Ponto", ponto.id, { codigo: ponto.codigo, ativo: ponto.ativo });
    return { ponto };
  }), "Ponto já cadastrado com este código");
}

export async function atualizarPonto(id: string, dados: unknown, usuario: AuthUser) {
  const perm = requirePermission(usuario, gerenciar);
  if (perm) return perm;
  const parsed = atualizarPontoSchema.safeParse(dados);
  if (!parsed.success) return { error: "Dados de ponto inválidos", status: 422 };

  return comUnicidade(() => prisma.$transaction(async (tx) => {
    const encontrados = await tx.$queryRaw<{id: string}[]>`SELECT id FROM pontos WHERE id = ${id} FOR UPDATE`;
    if (!encontrados.length) return { error: "Ponto não encontrado", status: 404 };
    const ponto = await tx.ponto.update({ where: { id }, data: parsed.data, select: camposPonto });
    await auditar(tx, usuario, "PONTO_ATUALIZADO", "Ponto", id, { campos: Object.keys(parsed.data), ativo: ponto.ativo });
    return { ponto };
  }), "Ponto já cadastrado com este código");
}

const conflitoAcionador = "O ponto já tem um dispositivo ativo responsável pelo acionamento";
const lprEmObservacao = { error: "Câmera LPR opera somente em observação", status: 422 };

export async function criarDispositivo(dados: unknown, usuario: AuthUser) {
  const perm = requirePermission(usuario, gerenciar);
  if (perm) return perm;
  const parsed = dispositivoSchema.safeParse(dados);
  if (!parsed.success) return { error: "Dados de dispositivo inválidos", status: 422 };
  if (parsed.data.tipo === "HIKVISION_LPR" && parsed.data.responsavelAcionamento) return lprEmObservacao;

  return comUnicidade(() => prisma.$transaction(async (tx) => {
    const ponto = await obterPonto(tx, parsed.data.pontoId);
    if (!ponto) return { error: "Ponto não encontrado", status: 404 };
    if (!ponto.ativo) return { error: "Ponto inativo", status: 409 };
    const dispositivo = await tx.dispositivo.create({ data: parsed.data, select: camposDispositivo });
    await auditar(tx, usuario, "DISPOSITIVO_CRIADO", "Dispositivo", dispositivo.id, {
      pontoId: ponto.id, tipo: dispositivo.tipo, responsavelAcionamento: dispositivo.responsavelAcionamento,
    });
    return { dispositivo };
  }), conflitoAcionador);
}

export async function atualizarDispositivo(id: string, dados: unknown, usuario: AuthUser) {
  const perm = requirePermission(usuario, gerenciar);
  if (perm) return perm;
  const parsed = atualizarDispositivoSchema.safeParse(dados);
  if (!parsed.success) return { error: "Dados de dispositivo inválidos", status: 422 };

  return comUnicidade(() => prisma.$transaction(async (tx) => {
    const atual = await obterDispositivo(tx, id);
    if (!atual) return { error: "Dispositivo não encontrado", status: 404 };
    const novo = { ...atual, ...parsed.data };
    if (novo.tipo !== atual.tipo && (
      await tx.acesso.findFirst({ where: { dispositivoId: id }, select: { id: true } }) ||
      await tx.leituraVeicular.findFirst({ where: { dispositivoId: id }, select: { id: true } })
    )) return { error: "Há leituras deste dispositivo. Cadastre o novo tipo separadamente.", status: 409 };
    if (novo.tipo === "HIKVISION_LPR" && novo.responsavelAcionamento) return lprEmObservacao;
    const ponto = await obterPonto(tx, novo.pontoId);
    if (!ponto) return { error: "Ponto não encontrado", status: 404 };
    if (!ponto.ativo && (novo.ativo || novo.pontoId !== atual.pontoId)) return { error: "Ponto inativo", status: 409 };
    const dispositivo = await tx.dispositivo.update({ where: { id }, data: parsed.data, select: camposDispositivo });
    await auditar(tx, usuario, "DISPOSITIVO_ATUALIZADO", "Dispositivo", id, {
      campos: Object.keys(parsed.data), pontoId: ponto.id, ativo: dispositivo.ativo,
      responsavelAcionamento: dispositivo.responsavelAcionamento,
    });
    return { dispositivo };
  }), conflitoAcionador);
}

export async function testarConexaoDispositivo(dispositivoId: string, usuario: AuthUser, opcoes: unknown = {}) {
  const perm = requirePermission(usuario, gerenciar);
  if (perm) return perm;
  const parsed = testeConexaoSchema.safeParse(opcoes);
  if (!parsed.success) return { error: "Cenário de comunicação inválido", status: 422 };

  return prisma.$transaction(async (tx) => {
    const device = await obterDispositivo(tx, dispositivoId);
    if (!device) return { error: "Dispositivo não encontrado", status: 404 };
    const ponto = await obterPonto(tx, device.pontoId);
    if (!device.ativo || !ponto?.ativo) return { error: "Dispositivo ou ponto inativo", status: 409 };
    const resposta = await testarAdaptadorSimulado(parsed.data.cenario);
    const timestamp = new Date();
    await tx.dispositivo.update({
      where: { id: dispositivoId },
      data: { estadoComunicacaoSimulada: resposta.estado, ultimaAtividadeSimulada: timestamp },
    });
    await auditar(tx, usuario, "TESTE_COMUNICACAO_SIMULADO", "Dispositivo", dispositivoId, { estado: resposta.estado });
    return { teste: { dispositivoId, ponto: ponto.nome, tipo: device.tipo, simulado: true, timestamp: timestamp.toISOString(), ...resposta } };
  });
}

export async function registrarEventoSimulado(dispositivoId: string, dados: unknown, usuario: AuthUser) {
  const perm = requirePermission(usuario, gerenciar);
  if (perm) return perm;
  const parsed = eventoSimuladoSchema.safeParse(dados);
  if (!parsed.success) return { error: "Evento simulado inválido", status: 422 };
  const { eventoExterno, horarioOrigem } = parsed.data;

  return prisma.$transaction(async (tx) => {
    const device = await obterDispositivo(tx, dispositivoId);
    if (!device) return { error: "Dispositivo não encontrado", status: 404 };
    const existente = await tx.eventoSimulado.findUnique({
      where: { dispositivoId_eventoExterno: { dispositivoId, eventoExterno } },
    });
    if (existente) return { evento: existente, repetido: true, simulado: true };
    const ponto = await obterPonto(tx, device.pontoId);
    if (!device.ativo || !ponto?.ativo) return { error: "Dispositivo ou ponto inativo", status: 409 };
    const horarioRecebimento = new Date();
    const evento = await tx.eventoSimulado.create({
      data: { dispositivoId, pontoId: ponto.id, eventoExterno, horarioOrigem: new Date(horarioOrigem),
        horarioRecebimento, ...interpretarEventoSimulado(device.tipo, ponto.tipo) },
    });
    await tx.dispositivo.update({
      where: { id: dispositivoId },
      data: { estadoComunicacaoSimulada: "ONLINE", ultimaAtividadeSimulada: horarioRecebimento },
    });
    await auditar(tx, usuario, "EVENTO_SIMULADO", "Dispositivo", dispositivoId, { eventoId: evento.id, pontoId: ponto.id });
    return { evento, repetido: false, simulado: true };
  });
}
