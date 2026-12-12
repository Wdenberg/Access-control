import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission, type AuthUser } from "@/lib/auth/middleware";
import { placaSchema } from "./veiculo.schema";

const eventoSchema = z.object({
  eventoExterno: z.string().trim().min(1).max(128),
  faixa: z.string().trim().min(1).max(64),
  horarioOrigem: z.string().datetime({ offset: true }).pipe(z.coerce.date()),
  valor: z.string().trim().max(128).nullable(),
});

// Janela exclusiva do simulador até a medição por modelo e faixa na bancada.
const janelaSimuladaMs = 5_000;

export async function registrarObservacao(dispositivoId: string, dados: unknown, usuario: AuthUser) {
  const perm = requirePermission(usuario, "gerenciar_contas_permissoes_pontos_dispositivos");
  if (perm) return perm;
  const parsed = eventoSchema.safeParse(dados);
  if (!parsed.success) return { error: "Evento simulado inválido", status: 422 };
  const { eventoExterno, faixa, horarioOrigem } = parsed.data;

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM dispositivos WHERE id = ${dispositivoId} FOR UPDATE`;
    const device = await tx.dispositivo.findUnique({ where: { id: dispositivoId } });
    if (!device) return { error: "Dispositivo não encontrado", status: 404 };
    const { pontoId } = device;
    // O lock no ponto serializa deduplicação e associação das leituras dos dois dispositivos.
    await tx.$queryRaw`SELECT id FROM pontos WHERE id = ${pontoId} FOR UPDATE`;
    const existente = await tx.observacaoVeicular.findUnique({
      where: { dispositivoId_eventoExterno: { dispositivoId, eventoExterno } },
    });
    if (existente) return { observacao: existente, repetido: true, simulado: true };
    const ponto = await tx.ponto.findUnique({ where: { id: pontoId } });
    if (!device.ativo || !ponto?.ativo) return { error: "Dispositivo ou ponto inativo", status: 409 };
    if (!["ENTRADA_VEICULAR", "SAIDA_VEICULAR", "MISTO"].includes(ponto.tipo)) {
      return { error: "Ponto incompatível com leitura veicular", status: 409 };
    }
    if (!["HIKVISION_LPR", "IDUHF", "IDUHF_LITE"].includes(device.tipo)) {
      return { error: "Modelo incompatível com leitura veicular", status: 422 };
    }

    const tipo = device.tipo === "HIKVISION_LPR" ? "PLACA" : "TAG";
    let valor = parsed.data.valor || null;
    let veiculoId: string | null = null;
    let resultado = "NAO_CADASTRADO";
    if (tipo === "PLACA") {
      const placa = placaSchema.safeParse(valor);
      if (placa.success) {
        valor = placa.data;
        const veiculo = await tx.veiculo.findUnique({ where: { placa: valor } });
        veiculoId = veiculo?.ativo ? veiculo.id : null;
      } else {
        resultado = "FALHA_OCR";
      }
    } else {
      if (!valor) return { error: "Tag vazia", status: 422 };
      const tag = await tx.tagVeiculo.findUnique({ where: { tag: valor }, include: { veiculo: true } });
      veiculoId = tag?.ativa && tag.veiculo.ativo ? tag.veiculoId : null;
    }

    let parId: string | null = null;
    if (veiculoId) {
      resultado = "OBSERVADO";
      const candidatas = await tx.observacaoVeicular.findMany({
        where: {
          pontoId, faixa, tipo: tipo === "TAG" ? "PLACA" : "TAG", resultado: "OBSERVADO",
          horarioOrigem: {
            gte: new Date(horarioOrigem.getTime() - janelaSimuladaMs),
            lte: new Date(horarioOrigem.getTime() + janelaSimuladaMs),
          },
        },
        take: 2,
      });
      const [par] = candidatas;
      if (candidatas.length === 1 && par) {
        parId = par.id;
        resultado = par.veiculoId === veiculoId ? "CORRELACIONADO" : "DIVERGENCIA";
      }
    }
    const horarioRecebimento = new Date();
    const observacao = await tx.observacaoVeicular.create({
      data: { dispositivoId, eventoExterno, pontoId, faixa, horarioOrigem, horarioRecebimento, tipo, valor, veiculoId, resultado, parId },
    });
    if (parId) {
      await tx.observacaoVeicular.update({ where: { id: parId }, data: { resultado, parId: observacao.id } });
    }
    await tx.dispositivo.update({
      where: { id: dispositivoId },
      data: { ultimaAtividadeSimulada: horarioRecebimento, estadoComunicacaoSimulada: "ONLINE" },
    });
    await tx.auditoria.create({
      data: { usuarioId: usuario.usuarioId, acao: "OBSERVACAO_VEICULAR_SIMULADA", entidade: "Dispositivo",
        entidadeId: dispositivoId, depois: { observacaoId: observacao.id, pontoId } },
    });
    return { observacao, repetido: false, simulado: true };
  });
}
