import { prisma } from "@/lib/prisma";
import { modoSimulado } from "@/modules/facial/modo";
import type { AtendimentoStatus, PontoTipo, Prisma } from "@prisma/client";
import { atendimentoSchema, confirmacaoSchema, liberacaoManualSchema } from "./atendimento.schema";
import { requirePermission } from "@/lib/auth/middleware";
import type { AuthUser } from "@/lib/auth/middleware";

const tiposEntrada: PontoTipo[] = ["ENTRADA_PEDESTRE", "ENTRADA_VEICULAR"];
const dadosPonto = { id: true, nome: true, tipo: true } as const;
const dadosPessoa = { id: true, nome: true, tipo: true, cpfMascarado: true } as const;

function temEscopoNoPonto(usuario: AuthUser, pontoId: string) {
  return usuario.papel === "administrador" || usuario.permissoes.includes(`liberar_manualmente_em_ponto:${pontoId}`);
}

export async function listarPontosDeEntrada(usuario: AuthUser) {
  const permissoes = ["acessar_painel_e_historico", "cadastrar_moradores_visitantes_prestadores",
    "registrar_confirmacao_morador", "liberar_manualmente_em_ponto"];
  if (!permissoes.some((p) => usuario.permissoes.includes(p))) return { error: "Permissão insuficiente", status: 403 };
  const pontos = await prisma.ponto.findMany({
    where: { ativo: true, tipo: { in: tiposEntrada } }, select: dadosPonto, orderBy: [{ nome: "asc" }, { id: "asc" }],
  });
  return { pontos: pontos.map((ponto) => ({ ...ponto,
    liberacaoPermitida: usuario.permissoes.includes("liberar_manualmente_em_ponto") && temEscopoNoPonto(usuario, ponto.id),
  })) };
}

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
      pessoa: { select: dadosPessoa },
      visitante: { select: dadosPessoa },
      unidadeResponsavel: { select: { id: true, bloco: true, apartamento: true } },
      ponto: { select: dadosPonto },
      liberacoes: { orderBy: { criadoEm: "asc" }, take: 1,
        select: { id: true, criadoEm: true, operadorId: true, pontosEscopo: true } },
    },
    orderBy: [{ criadoEm: "desc" }, { id: "desc" }],
  });

  const nextCursor = atendimentos.length > take ? atendimentos[take - 1]?.id : undefined;
  const data = atendimentos.slice(0, take);

  const [confirmadores, eventos] = await Promise.all([
    prisma.pessoa.findMany({ where: { id: { in: data.flatMap(a => a.confirmadoPor ? [a.confirmadoPor] : []) } },
      select: { id: true, nome: true } }),
    prisma.auditoria.findMany({ where: { entidade: "atendimentos", entidadeId: { in: data.map(a => a.id) },
      acao: { in: ["CONFIRMAR_ATENDIMENTO", "LIBERACAO_NEGADA"] } },
      select: { acao: true, entidadeId: true, depois: true, criadoEm: true, usuario: { select: { id: true, nome: true } } },
      orderBy: [{ criadoEm: "desc" }, { id: "desc" }] }),
  ]);
  const moradores = new Map(confirmadores.map(p => [p.id, p]));
  const operadores = new Map<string, { id: string; nome: string }>();
  const negativas = new Map<string, { criadoEm: string; razao: string | null; pontoId: string | null }[]>();
  for (const evento of eventos) {
    const id = evento.entidadeId;
    if (!id) continue;
    if (evento.acao === "CONFIRMAR_ATENDIMENTO") {
      if (evento.usuario) operadores.set(id, evento.usuario);
    } else {
      const detalhes = evento.depois && typeof evento.depois === "object" && !Array.isArray(evento.depois) ? evento.depois : {};
      const itens = negativas.get(id) ?? [];
      itens.push({ criadoEm: evento.criadoEm.toISOString(),
        razao: typeof detalhes["razao"] === "string" ? detalhes["razao"] : null,
        pontoId: typeof detalhes["pontoId"] === "string" ? detalhes["pontoId"] : null });
      negativas.set(id, itens);
    }
  }

  return {
    atendimentos: data.map((a) => ({
      id: a.id,
      status: a.status,
      destinoServico: (a.visitante ?? a.pessoa).tipo === "PRESTADOR" ? a.destinoServico ?? "Destino não informado" : null,
      ponto: a.ponto,
      confirmadoPor: a.confirmadoPor,
      confirmadoEm: a.confirmadoEm?.toISOString() ?? null,
      decisao: a.confirmadoEm ? (a.status === "NEGADO" ? "NEGADO" : "AUTORIZADO") : null,
      moradorConfirmador: a.confirmadoPor ? moradores.get(a.confirmadoPor) ?? null : null,
      operadorConfirmacao: operadores.get(a.id) ?? null,
      liberacoesNegadas: negativas.get(a.id) ?? [],
      intencaoLiberacao: a.liberacoes[0] ? { id: a.liberacoes[0].id, operadorId: a.liberacoes[0].operadorId,
        pontoId: a.liberacoes[0].pontosEscopo[0] ?? null, criadoEm: a.liberacoes[0].criadoEm.toISOString() } : null,
      entradaEm: a.entradaEm?.toISOString() ?? null,
      finalizadoEm: a.finalizadoEm?.toISOString() ?? null,
      canalConfirmacao: a.canalConfirmacao,
      pontosElegiveis: a.pontosElegiveis,
      validadeFim: a.validadeFim?.toISOString() ?? null,
      criadoEm: a.criadoEm.toISOString(),
      pessoa: a.pessoa,
      visitante: a.visitante,
      unidadeResponsavel: a.unidadeResponsavel,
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
  const { pessoaId, visitanteId, unidadeResponsavelId, pontoId, observacoes, destinoServico } = parsed.data;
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
    const ponto = await tx.ponto.findFirst({ where: { id: pontoId, ativo: true, tipo: { in: tiposEntrada } } });
    if (!temporario || !vinculo || !ponto || !unidade) {
      return { error: "Pessoa, unidade ou ponto inválido para esta chegada", status: 422 };
    }
    if (temporario.tipo === "PRESTADOR" && !destinoServico) return { error: "Informe o destino do serviço", status: 422 };

    const mesmaPessoa: Prisma.AtendimentoWhereInput = {
      OR: [{ visitanteId: visitante }, { visitanteId: null, pessoaId: visitante }],
    };
    const pendente = await tx.atendimento.findFirst({ where: { ...mesmaPessoa, status: "AGUARDANDO_MORADOR" } });
    if (pendente) return { error: "Já existe atendimento aguardando para esta pessoa", status: 409 };

    // A previous approval can never authorize a new arrival.
    await tx.atendimento.updateMany({
      where: { ...mesmaPessoa, status: "AUTORIZADO", finalizadoEm: null, entradaEm: null },
      data: { status: "CANCELADO", finalizadoEm: new Date() },
    });
    const atendimento = await tx.atendimento.create({
      data: { pessoaId, visitanteId, unidadeResponsavelId, pontoId, pontosElegiveis: [], observacoes,
        destinoServico: temporario.tipo === "PRESTADOR" ? destinoServico : null },
      select: { id: true, status: true, pessoaId: true, pontoId: true, destinoServico: true, criadoEm: true },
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
    if (pontos.length && await tx.ponto.count({ where: { id: { in: pontos }, ativo: true, tipo: { in: tiposEntrada } } }) !== pontos.length) {
      return { error: "Selecione pontos de entrada ativos", status: 422 };
    }

    const atualizado = await tx.atendimento.update({
      where: { id: atendimentoId },
      data: { status: decisao, canalConfirmacao, confirmadoPor: moradorId, confirmadoEm: agora,
        validadeInicio: validadeFim ? agora : null, validadeFim, pontosElegiveis: pontos },
      select: { id: true, status: true, canalConfirmacao: true, pontosElegiveis: true, confirmadoPor: true, confirmadoEm: true },
    });
    await tx.auditoria.create({ data: {
      usuarioId: usuario.usuarioId, acao: "CONFIRMAR_ATENDIMENTO", entidade: "atendimentos", entidadeId: atendimentoId,
      depois: { decisao, moradorId, unidadeResponsavelId },
    } });
    return { atendimento: { ...atualizado, confirmadoEm: agora.toISOString() } };
  });
}

// As duas vias de entrada disputam o mesmo registro. A transação do chamador
// também deve gravar a decisão e a intenção antes de liberar o bloqueio.
export async function consumirEntrada(tx: Prisma.TransactionClient, atendimentoId: string, pontoId: string) {
  await tx.$queryRaw`SELECT id FROM atendimentos WHERE id = ${atendimentoId} FOR UPDATE`;
  const visita = await tx.atendimento.findUnique({
    where: { id: atendimentoId },
    include: { pessoa: true, visitante: true, unidadeResponsavel: true },
  });
  if (!visita) return { error: "Atendimento não encontrado", status: 404 };
  if (visita.status !== "AUTORIZADO" || visita.finalizadoEm || visita.entradaEm) {
    return { error: "Atendimento sem autorização de entrada disponível", status: 409 };
  }
  const agora = new Date();
  if (visita.validadeFim && visita.validadeFim <= agora) {
    await tx.atendimento.update({ where: { id: atendimentoId }, data: { status: "EXPIRADO", finalizadoEm: agora } });
    return { error: "Autorização expirada", status: 409 };
  }
  const pessoa = visita.visitante ?? visita.pessoa;
  if (!pessoa.ativo || pessoa.tipo === "MORADOR" || !visita.unidadeResponsavel?.ativa ||
      !visita.confirmadoPor || !visita.confirmadoEm || !visita.validadeFim || !visita.validadeInicio || visita.validadeInicio > agora) {
    return { error: "Confirmação inválida para entrada temporária", status: 409 };
  }
  const morador = await tx.pessoa.findFirst({
    where: { id: visita.confirmadoPor, ativo: true, tipo: "MORADOR", unidadeId: visita.unidadeResponsavel.id },
  });
  if (!morador) return { error: "Vínculo do morador confirmador inativo", status: 409 };
  const ponto = await tx.ponto.findFirst({
    where: { id: pontoId, ativo: true, tipo: { in: tiposEntrada } },
    select: { tipo: true, dispositivos: {
      where: { ativo: true, responsavelAcionamento: true, tipo: "IDFACE_MAX" }, select: { id: true },
    } },
  });
  if (!ponto || !visita.pontosElegiveis.includes(pontoId)) return { error: "Ponto inelegível para entrada", status: 403 };
  await tx.atendimento.update({ where: { id: atendimentoId }, data: { entradaEm: agora } });
  return { pessoaId: pessoa.id, moradorId: morador.id, agora,
    dispositivoId: ponto.tipo === "ENTRADA_PEDESTRE" ? ponto.dispositivos[0]?.id : undefined };
}

export async function registrarLiberacaoManual(pontoId: string, dados: unknown, usuario: AuthUser) {
  const perm = requirePermission(usuario, "liberar_manualmente_em_ponto");
  if (perm) return perm;
  const parsed = liberacaoManualSchema.safeParse(dados);
  if (!parsed.success) return { error: "Atendimento e motivo são obrigatórios", status: 422 };
  const { atendimentoId, motivo } = parsed.data;
  return prisma.$transaction(async tx => {
    const recusar = async (error: string, status: number) => {
      await tx.auditoria.create({ data: { usuarioId: usuario.usuarioId, acao: "LIBERACAO_NEGADA",
        entidade: "atendimentos", entidadeId: atendimentoId, depois: { pontoId, razao: error } } });
      return { error, status };
    };

    if (!temEscopoNoPonto(usuario, pontoId)) {
      return recusar("Operador sem escopo neste ponto", 403);
    }
    // A ordem dos bloqueios deve coincidir com a do reconhecimento facial.
    await tx.$queryRaw`SELECT id FROM dispositivos WHERE "pontoId" = ${pontoId}
      AND ativo AND "responsavelAcionamento" AND tipo = 'IDFACE_MAX' FOR SHARE`;
    await tx.$queryRaw`SELECT id FROM pontos WHERE id = ${pontoId} FOR SHARE`;
    await tx.$queryRaw`SELECT id FROM pessoas WHERE id = (
      SELECT COALESCE("visitanteId", "pessoaId") FROM atendimentos WHERE id = ${atendimentoId}
    ) FOR SHARE`;
    const entrada = await consumirEntrada(tx, atendimentoId, pontoId);
    if (entrada.error !== undefined) return recusar(entrada.error, entrada.status);
    await tx.liberacaoManual.create({ data: { atendimentoId, operadorId: usuario.usuarioId, motivo, pontosEscopo: [pontoId] } });
    if (entrada.dispositivoId && modoSimulado()) {
      await tx.acesso.create({ data: {
        atendimentoId, pontoId, dispositivoId: entrada.dispositivoId, pessoaId: entrada.pessoaId,
        tipo: "MANUAL", sentido: "ENTRADA", resultado: "AUTORIZADO", simulado: true,
        horarioOrigem: entrada.agora, horarioRecebimento: entrada.agora, processadoEm: entrada.agora,
        comando: { create: { criadoEm: entrada.agora } },
      } });
    }
    await tx.auditoria.create({ data: { usuarioId: usuario.usuarioId, acao: "LIBERACAO_MANUAL",
      entidade: "atendimentos", entidadeId: atendimentoId, depois: { pontoId, moradorId: entrada.moradorId } } });
    return { ok: true };
  });
}
