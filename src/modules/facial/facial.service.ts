import { randomUUID } from "node:crypto";
import type { PontoTipo, Prisma, Sentido } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { consumirEntrada } from "@/modules/atendimento/atendimento.service";

type Tx = Prisma.TransactionClient;
type Erro = { error: string; status: number };

function sentidoDoPonto(tipo: PontoTipo): Sentido {
  if (tipo === "ENTRADA_PEDESTRE") return "ENTRADA";
  if (tipo === "SAIDA_PEDESTRE") return "SAIDA";
  return "DESCONHECIDO";
}

export function avaliarRegraFacial(regra: {
  pontoAtivo: boolean; tipoPonto: PontoTipo; dispositivoAtivo: boolean; responsavel: boolean;
  credencialAtiva: boolean; mesmoPonto: boolean; pessoaAtiva: boolean; morador: boolean; unidadeAtiva: boolean;
}) {
  if (!regra.pontoAtivo || sentidoDoPonto(regra.tipoPonto) === "DESCONHECIDO") return "Ponto sem sentido pedestre ativo";
  if (!regra.dispositivoAtivo || !regra.responsavel) return "Terminal sem autorização de acionamento";
  if (!regra.credencialAtiva) return "Credencial revogada";
  if (!regra.mesmoPonto) return "Ponto ou sentido diferente do vínculo";
  if (!regra.pessoaAtiva) return "Pessoa inativa";
  if (regra.morador && !regra.unidadeAtiva) return "Morador sem unidade ativa";
  return null;
}

// Mesma ordem de bloqueio da configuração. A fila é por terminal, inclusive
// para retransmissões simultâneas do mesmo identificador.
async function bloquearMax(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM dispositivos WHERE id = ${id} FOR UPDATE`;
  const max = await tx.dispositivo.findFirst({ where: { id, tipo: "IDFACE_MAX" } });
  if (!max) return null;
  await tx.$queryRaw`SELECT id FROM pontos WHERE id = ${max.pontoId} FOR SHARE`;
  const ponto = await tx.ponto.findUniqueOrThrow({ where: { id: max.pontoId } });
  return { max, ponto };
}

export async function cadastrarFacial(dispositivoId: string, pessoaId: string, userId: string,
  operadorId: string, simulado = true) {
  return prisma.$transaction(async tx => {
    const alvo = await bloquearMax(tx, dispositivoId);
    if (!alvo) return { error: "iDFace Max não encontrado", status: 404 };
    const { max, ponto } = alvo;
    if (!max.ativo || !ponto.ativo || !max.responsavelAcionamento || sentidoDoPonto(ponto.tipo) === "DESCONHECIDO") {
      return { error: "Selecione o acionador ativo de uma entrada ou saída de pedestres", status: 409 };
    }
    const pessoa = await tx.pessoa.findFirst({ where: { id: pessoaId, ativo: true }, select: { id: true } });
    if (!pessoa) return { error: "Pessoa inativa ou inexistente", status: 422 };
    const chave = { dispositivoId, simulado, tipo: "FACIAL" as const, valor: userId };
    // Jamais reaproveitar um ID revogado para outra pessoa em caso de ressincronização.
    if (await tx.credencial.findFirst({ where: chave })) {
      return { error: "ID já utilizado neste terminal", status: 409 };
    }
    const credencial = await tx.credencial.create({ data: {
      ...chave, id: randomUUID(), pessoaId, pontoId: ponto.id, tipoPonto: ponto.tipo,
    } });
    await tx.auditoria.create({ data: {
      acao: "VINCULAR_FACIAL", usuarioId: operadorId, entidade: "credenciais", entidadeId: credencial.id,
      depois: { dispositivoId, pontoId: ponto.id, pessoaId, simulado },
    } });
    return { credencial };
  });
}

export async function revogarFacial(id: string, operadorId: string, simulado: boolean) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM credenciais WHERE id = ${id} FOR UPDATE`;
    const atual = await tx.credencial.findFirst({ where: { id, tipo: "FACIAL", simulado, dispositivoId: { not: null } } });
    if (!atual) return { error: "Vínculo facial não encontrado", status: 404 };
    if (!atual.ativa) return { error: "Vínculo já revogado", status: 409 };
    const credencial = await tx.credencial.update({
      where: { id }, data: { ativa: false, revogadaEm: new Date() },
    });
    await tx.auditoria.create({ data: {
      acao: "REVOGAR_FACIAL", usuarioId: operadorId, entidade: "credenciais", entidadeId: id,
      depois: { dispositivoId: atual.dispositivoId, pessoaId: atual.pessoaId, simulado: atual.simulado },
    } });
    return { credencial };
  });
}

async function decidirVisita(tx: Tx, pessoaId: string, pontoId: string, sentido: Sentido) {
  // A pessoa já está bloqueada contra novas chegadas. Só a última vale,
  // inclusive se a nova visita estiver pendente ou tiver sido negada.
  const [visita] = await tx.$queryRaw<{ id: string; podeSair: boolean }[]>`
    SELECT id, (status = 'AUTORIZADO' AND "entradaEm" IS NOT NULL AND "finalizadoEm" IS NULL) AS "podeSair"
    FROM atendimentos
    WHERE "visitanteId" = ${pessoaId} OR ("visitanteId" IS NULL AND "pessoaId" = ${pessoaId})
    ORDER BY "criadoEm" DESC, id DESC LIMIT 1 FOR UPDATE`;
  if (!visita) return { atendimentoId: null, motivo: "Sem atendimento" };
  const atendimentoId = visita.id;
  if (sentido === "ENTRADA") {
    const entrada = await consumirEntrada(tx, atendimentoId, pontoId);
    return { atendimentoId, motivo: entrada.error ?? null };
  }
  if (sentido !== "SAIDA" || !visita.podeSair) return { atendimentoId, motivo: "Sem entrada para esta saída" };
  await tx.atendimento.update({ where: { id: atendimentoId }, data: { finalizadoEm: new Date() } });
  return { atendimentoId, motivo: null };
}

type Identificacao = {
  dispositivoId: string; userId: string; eventoExterno: string; horarioOrigem: Date;
  simulado: boolean; operadorId?: string;
};

type AcessoComComando = Prisma.AcessoGetPayload<{ include: { comando: true } }>;

export async function identificarFacial(dado: Identificacao):
  Promise<Erro | { acesso: AcessoComComando; repetido: boolean; primeiroNome?: string }> {
  const { dispositivoId, userId, eventoExterno, simulado, horarioOrigem, operadorId } = dado;
  const horarioRecebimento = new Date();
  return prisma.$transaction(async tx => {
    const alvo = await bloquearMax(tx, dispositivoId);
    if (!alvo) return { error: "iDFace Max não encontrado", status: 404 };
    const { max, ponto } = alvo;
    const chave = { dispositivoId, simulado, eventoExterno };
    const anterior = await tx.acesso.findUnique({
      where: { dispositivoId_simulado_eventoExterno: chave }, include: { comando: true },
    });
    if (anterior) return { acesso: anterior, repetido: true };

    const sentido = sentidoDoPonto(ponto.tipo);
    await tx.$queryRaw`SELECT id FROM credenciais WHERE "dispositivoId" = ${dispositivoId}
      AND simulado = ${simulado} AND tipo = 'FACIAL' AND valor = ${userId} FOR SHARE`;
    const credencial = await tx.credencial.findUnique({ where: { dispositivoId_simulado_tipo_valor: {
      dispositivoId, simulado, tipo: "FACIAL", valor: userId,
    } } });
    let motivo: string | null = "Credencial desconhecida";
    let primeiroNome: string | undefined;
    let atendimentoId: string | null = null;
    if (credencial) {
      await tx.$queryRaw`SELECT id FROM pessoas WHERE id = ${credencial.pessoaId} FOR UPDATE`;
      const pessoa = await tx.pessoa.findUniqueOrThrow({
        where: { id: credencial.pessoaId }, select: { id: true, nome: true, tipo: true, ativo: true, unidade: { select: { ativa: true } } },
      });
      primeiroNome = pessoa.nome.trim().split(/\s+/)[0];
      motivo = avaliarRegraFacial({
        pontoAtivo: ponto.ativo, tipoPonto: ponto.tipo, dispositivoAtivo: max.ativo,
        responsavel: max.responsavelAcionamento, credencialAtiva: credencial.ativa && !credencial.revogadaEm,
        mesmoPonto: credencial.pontoId === ponto.id && credencial.tipoPonto === ponto.tipo,
        pessoaAtiva: pessoa.ativo, morador: pessoa.tipo === "MORADOR", unidadeAtiva: !!pessoa.unidade?.ativa,
      });
      if (!motivo && pessoa.tipo !== "MORADOR") {
        ({ motivo, atendimentoId } = await decidirVisita(tx, pessoa.id, ponto.id, sentido));
      }
    }
    const resultado = !credencial ? "NAO_CADASTRADO" : motivo ? "NEGADO" : "AUTORIZADO";
    const processadoEm = new Date();
    const acesso = await tx.acesso.create({
      data: {
        ...chave, id: randomUUID(), tipo: "FACIAL", horarioOrigem, horarioRecebimento, processadoEm,
        pontoId: ponto.id, pessoaId: credencial?.pessoaId, sentido, atendimentoId, resultado, motivo,
        comando: resultado === "AUTORIZADO" ? { create: { criadoEm: processadoEm } } : undefined,
      },
      include: { comando: true },
    });
    await tx.dispositivo.update({ where: { id: dispositivoId }, data: simulado ?
      { ultimaAtividadeSimulada: processadoEm, estadoComunicacaoSimulada: "ONLINE" } :
      { ultimaComunicacao: processadoEm } });
    await tx.auditoria.create({ data: {
      usuarioId: operadorId, acao: "DECISAO_FACIAL", entidade: "acessos", entidadeId: acesso.id,
      depois: { dispositivoId, simulado, atendimentoId, credencialId: credencial?.id ?? null, resultado, motivo },
    } });
    return { acesso, repetido: false, primeiroNome: resultado === "AUTORIZADO" ? primeiroNome : undefined };
  });
}

export async function registrarEvidencia(dispositivoId: string, acessoId: string,
  estado: "TIMEOUT" | "ACIONADO" | "PASSAGEM", simulado: boolean, operadorId?: string):
  Promise<Erro | { acesso: AcessoComComando }> {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM comandos_acesso WHERE "acessoId" = ${acessoId} FOR UPDATE`;
    const acesso = await tx.acesso.findFirst({
      where: { id: acessoId, tipo: "FACIAL", dispositivoId, simulado }, include: { comando: true },
    });
    if (!acesso?.comando) return { error: "Comando não encontrado neste terminal", status: 404 };
    const { comando } = acesso;
    // Repetições e timeouts atrasados não sobrescrevem evidência.
    if ((estado === "TIMEOUT" && comando.estado !== "PENDENTE") ||
        (estado === "ACIONADO" && comando.acionadoEm) ||
        (estado === "PASSAGEM" && comando.passagemEm)) return { acesso };
    const data = estado === "TIMEOUT" ? { estado: "INCERTO" } :
      estado === "ACIONADO" ? { estado, acionadoEm: new Date() } : { passagemEm: new Date() };
    const atualizado = await tx.comandoAcesso.update({ where: { acessoId }, data });
    await tx.auditoria.create({ data: {
      usuarioId: operadorId, acao: "EVIDENCIA_ACESSO", entidade: "acessos", entidadeId: acessoId,
      depois: { dispositivoId, simulado, estado },
    } });
    return { acesso: { ...acesso, comando: atualizado } };
  });
}
