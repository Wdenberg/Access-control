import { prisma } from "@/lib/prisma";
import type { AtendimentoStatus, Prisma } from "@prisma/client";
import { atendimentoSchema, confirmacaoSchema, liberacaoManualSchema } from "./atendimento.schema";
import { requirePermission } from "@/lib/auth/middleware";
import type { AuthUser } from "@/lib/auth/middleware";



export async function listarAtendimentos({
  cursor,
  take = 20,
  pontoId,
  status,
  usuario,
}: {
  cursor?: string;
  take?: number;
  pontoId?: string;
  status?: AtendimentoStatus;
  usuario: AuthUser;
}) {
  const perm = requirePermission(usuario, "acessar_painel_e_historico");
  if (perm) return perm;

  const atendimentos = await prisma.atendimento.findMany({
    take: take + 1,
    skip: cursor ? 1 : 0,
    cursor: cursor ? { id: cursor } : undefined,
    where: {
      ...(pontoId ? { pontoId } : {}),
      ...(status ? { status } : {}),
    },
    include: {
      pessoa: true,
      visitante: true,
      unidadeResponsavel: true,
      ponto: true,
    },
    orderBy: { criadoEm: "desc" },
  });

  const nextCursor = atendimentos.length > take ? atendimentos[take - 1]?.id : undefined;
  const data = atendimentos.slice(0, take);

  return {
    atendimentos: data.map((a) => ({
      id: a.id,
      status: a.status,
      canalConfirmacao: a.canalConfirmacao,
      pontosElegiveis: a.pontosElegiveis,
      validadeFim: a.validadeFim?.toISOString() ?? null,
      criadoEm: a.criadoEm.toISOString(),
      pessoa: {
        id: a.pessoa.id,
        nome: a.pessoa.nome,
        cpfMascarado: a.pessoa.cpfMascarado,
        tipo: a.pessoa.tipo,
      },
      visitante: a.visitante
        ? { id: a.visitante.id, nome: a.visitante.nome, cpfMascarado: a.visitante.cpfMascarado }
        : null,
      unidadeResponsavel: a.unidadeResponsavel
        ? { id: a.unidadeResponsavel.id, bloco: a.unidadeResponsavel.bloco, apartamento: a.unidadeResponsavel.apartamento }
        : null,
    })),
    total: data.length,
    nextCursor,
  };
}

export async function criarAtendimento(dados: unknown, usuario: AuthUser) {
  const perm = requirePermission(usuario, "cadastrar_moradores_visitantes_prestadores");
  if (perm) return perm;
  const parsed = atendimentoSchema.safeParse(dados);
  if (!parsed.success) return { error: "Dados inválidos", status: 422 };
  const { pessoaId, visitanteId, unidadeResponsavelId, pontoId, observacoes } = parsed.data;
  const visitante = visitanteId ?? pessoaId;

  return prisma.$transaction(async tx => {
    // Serialize arrivals for the same visitor, including visits using the older two-person layout.
    await tx.$queryRaw`SELECT id FROM pessoas WHERE id = ${visitante} FOR UPDATE`;
    const temporario = await tx.pessoa.findFirst({
      where: { id: visitante, ativo: true, tipo: { in: ["VISITANTE", "PRESTADOR"] } },
    });
    const vinculo = visitante !== pessoaId
      ? await tx.pessoa.findFirst({ where: { id: pessoaId, tipo: "MORADOR", ativo: true, unidadeId: unidadeResponsavelId } })
      : temporario;
    const unidade = await tx.unidade.findFirst({ where: { id: unidadeResponsavelId, ativa: true } });
    const ponto = await tx.ponto.findFirst({ where: { id: pontoId, ativo: true } });
    if (!temporario || !vinculo || !ponto || !unidade) {
      return { error: "Pessoa, unidade ou ponto inválido para esta chegada", status: 422 };
    }

    const mesmaPessoa: Prisma.AtendimentoWhereInput = {
      OR: [{ visitanteId: visitante }, { visitanteId: null, pessoaId: visitante }],
    };
    const pendente = await tx.atendimento.findFirst({ where: { ...mesmaPessoa, status: "AGUARDANDO_MORADOR" } });
    if (pendente) return { error: "Já existe atendimento aguardando para esta pessoa", status: 409 };

    // A previous approval can never authorize a new arrival.
    await tx.atendimento.updateMany({
      where: { ...mesmaPessoa, status: "AUTORIZADO", finalizadoEm: null, liberacoes: { none: {} } },
      data: { status: "CANCELADO", finalizadoEm: new Date() },
    });
    const atendimento = await tx.atendimento.create({
      data: { pessoaId, visitanteId, unidadeResponsavelId, pontoId, pontosElegiveis: [], observacoes },
      select: { id: true, status: true, pessoaId: true, pontoId: true, criadoEm: true },
    });
    await tx.auditoria.create({
      data: { usuarioId: usuario.usuarioId, acao: "CRIAR_ATENDIMENTO", entidade: "atendimentos", entidadeId: atendimento.id },
    });
    return { atendimento: { ...atendimento, criadoEm: atendimento.criadoEm.toISOString() } };
  });
}

export async function registrarConfirmacao(atendimentoId: string, dados: unknown, usuario: AuthUser) {
  const perm = requirePermission(usuario, "registrar_confirmacao_morador");
  if (perm) return perm;
  const parsed = confirmacaoSchema.safeParse(dados);
  if (!parsed.success) return { error: "Confirmação inválida", status: 422 };
  const { unidadeResponsavelId, moradorId, canalConfirmacao, decisao, pontosElegiveis } = parsed.data;

  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM atendimentos WHERE id = ${atendimentoId} FOR UPDATE`;
    const atendimento = await tx.atendimento.findUnique({ where: { id: atendimentoId } });
    if (!atendimento) return { error: "Atendimento não encontrado", status: 404 };
    if (atendimento.status !== "AGUARDANDO_MORADOR") return { error: "Atendimento não aguarda confirmação", status: 409 };
    if (unidadeResponsavelId !== atendimento.unidadeResponsavelId) return { error: "Unidade divergente", status: 403 };

    const morador = await tx.pessoa.findFirst({
      where: { id: moradorId, tipo: "MORADOR", ativo: true, unidadeId: unidadeResponsavelId, unidade: { ativa: true } },
    });
    if (!morador) return { error: "Morador sem vínculo ativo na unidade responsável", status: 403 };

    const agora = new Date();
    const validadeFim = decisao === "AUTORIZADO" && parsed.data.validadeFim ? new Date(parsed.data.validadeFim) : null;
    const pontos = decisao === "AUTORIZADO" ? [...new Set(pontosElegiveis)] : [];
    if (validadeFim && validadeFim <= agora) return { error: "Validade encerrada", status: 422 };
    if (pontos.length && await tx.ponto.count({ where: { id: { in: pontos }, ativo: true } }) !== pontos.length) {
      return { error: "Ponto elegível inexistente ou inativo", status: 422 };
    }

    const atualizado = await tx.atendimento.update({
      where: { id: atendimentoId },
      data: { status: decisao, canalConfirmacao, confirmadoPor: moradorId, confirmadoEm: agora,
        validadeInicio: validadeFim ? agora : null, validadeFim, pontosElegiveis: pontos },
      select: { id: true, status: true, canalConfirmacao: true, pontosElegiveis: true, confirmadoPor: true, confirmadoEm: true },
    });
    await tx.auditoria.create({ data: {
      usuarioId: usuario.usuarioId, acao: "CONFIRMAR_ATENDIMENTO", entidade: "atendimentos", entidadeId: atendimentoId,
      depois: { decisao, moradorId, unidadeResponsavelId, canalConfirmacao },
    } });
    return { atendimento: { ...atualizado, confirmadoEm: agora.toISOString() } };
  });
}

// The release is an intention. Passage and physical actuation require separate evidence.
export async function registrarLiberacaoManual(pontoId: string, dados: unknown, usuario: AuthUser) {
  const perm = requirePermission(usuario, "liberar_manualmente_em_ponto");
  if (perm) return perm;
  const parsed = liberacaoManualSchema.safeParse(dados);
  if (!parsed.success) return { error: "Atendimento e motivo são obrigatórios", status: 422 };
  const { atendimentoId, motivo } = parsed.data;
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM atendimentos WHERE id = ${atendimentoId} FOR UPDATE`;
    const visita = await tx.atendimento.findUnique({ where: { id: atendimentoId },
      include: { pessoa: true, visitante: true, unidadeResponsavel: true, liberacoes: { take: 1 } },
    });
    const agora = new Date();
    const recusar = async (error: string, status: number) => {
      await tx.auditoria.create({ data: { usuarioId: usuario.usuarioId, acao: "LIBERACAO_NEGADA",
        entidade: "atendimentos", entidadeId: atendimentoId, depois: { pontoId, razao: error } } });
      return { error, status };
    };

    if (usuario.papel !== "administrador" && !usuario.permissoes.includes(`liberar_manualmente_em_ponto:${pontoId}`)) {
      return recusar("Operador sem escopo neste ponto", 403);
    }
    if (!visita) return recusar("Atendimento não encontrado", 404);
    if (visita.status !== "AUTORIZADO" || visita.finalizadoEm || visita.liberacoes.length) {
      return recusar("Atendimento sem autorização de entrada disponível", 409);
    }
    if (visita.validadeFim && visita.validadeFim <= agora) {
      await tx.atendimento.update({ where: { id: atendimentoId }, data: { status: "EXPIRADO", finalizadoEm: agora } });
      return recusar("Autorização expirada", 409);
    }
    const pessoa = visita.visitante ?? visita.pessoa;
    if (!pessoa.ativo || pessoa.tipo === "MORADOR" || !visita.unidadeResponsavel?.ativa ||
        !visita.confirmadoPor || !visita.confirmadoEm || !visita.validadeFim || !visita.validadeInicio || visita.validadeInicio > agora) {
      return recusar("Confirmação inválida para entrada temporária", 409);
    }
    const morador = await tx.pessoa.findFirst({ where: { id: visita.confirmadoPor, ativo: true, tipo: "MORADOR", unidadeId: visita.unidadeResponsavel.id } });
    if (!morador) return recusar("Vínculo do morador confirmador inativo", 409);
    const ponto = await tx.ponto.findFirst({ where: { id: pontoId, ativo: true, tipo: { in: ["ENTRADA_PEDESTRE", "ENTRADA_VEICULAR"] } } });
    if (!ponto || !visita.pontosElegiveis.includes(pontoId)) return recusar("Ponto inelegível para entrada", 403);
    await tx.liberacaoManual.create({ data: { atendimentoId, operadorId: usuario.usuarioId, motivo, pontosEscopo: [pontoId] } });
    await tx.auditoria.create({ data: { usuarioId: usuario.usuarioId, acao: "LIBERACAO_MANUAL",
      entidade: "atendimentos", entidadeId: atendimentoId, depois: { pontoId, moradorId: visita.confirmadoPor } } });
    return { ok: true };
  });
}
