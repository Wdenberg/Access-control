import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { config } from "@/lib/config";
import { requirePermission, type AuthUser } from "@/lib/auth/middleware";
import { responderConfiguracao } from "@/modules/dispositivos/dispositivo.http";
import { configuracao, modoSimulado } from "./control-id";
import { cadastrarFacial, identificarFacial, registrarEvidencia, revogarFacial } from "./facial.service";
import { eventoDTO, evidencia, filtros, id, simulacao, vinculo, type Vinculos } from "./facial.schema";

const invalido = { error: "Confira os dados da operação facial.", status: 422 };
const indisponivel = { error: "Modo de simulação desativado.", status: 409 };

function gerenciar(req: Request, status: number, fn: (u: AuthUser) => Promise<object>) {
  return responderConfiguracao(req, status, async u =>
    requirePermission(u, "gerenciar_contas_permissoes_pontos_dispositivos") ?? fn(u));
}

export function listar(req: Request) {
  return gerenciar(req, 200, async () => {
    const pessoa = id.safeParse(new URL(req.url).searchParams.get("pessoaId"));
    if (!pessoa.success) return invalido;
    const simulado = modoSimulado();
    const [dispositivos, credenciais] = await Promise.all([
      prisma.dispositivo.findMany({
        where: { tipo: "IDFACE_MAX", ativo: true, responsavelAcionamento: true,
          ponto: { ativo: true, tipo: { in: ["ENTRADA_PEDESTRE", "SAIDA_PEDESTRE"] } } },
        select: { id: true, modelo: true, ponto: { select: { nome: true } } }, orderBy: { modelo: "asc" },
      }),
      prisma.credencial.findMany({ where: { pessoaId: pessoa.data, tipo: "FACIAL", simulado, dispositivoId: { not: null } },
        select: { id: true, dispositivoId: true, ativa: true, valor: true }, orderBy: { criadoEm: "desc" } }),
    ]);
    return { simulado, dispositivos: dispositivos.filter(d => simulado || configuracao(d.id)), credenciais } satisfies Vinculos;
  });
}

export function cadastrar(req: Request) {
  return gerenciar(req, 201, async u => {
    const dados = vinculo.safeParse(await req.json().catch(() => null));
    if (!dados.success) return invalido;
    const { dispositivoId, pessoaId, userId } = dados.data;
    if (!modoSimulado() && !configuracao(dispositivoId)) return { error: "Terminal sem configuração.", status: 409 };
    const r = await cadastrarFacial(dispositivoId, pessoaId, userId, u.usuarioId, modoSimulado());
    return "error" in r ? r : { id: r.credencial.id };
  });
}

export function revogar(req: Request, chave: string) {
  return gerenciar(req, 200, async u => {
    if (!z.object({ ativa: z.literal(false) }).strict().safeParse(await req.json().catch(() => null)).success) return invalido;
    const r = await revogarFacial(chave, u.usuarioId, modoSimulado());
    return "error" in r ? r : { id: r.credencial.id };
  });
}

export function simular(req: Request, dispositivoId: string) {
  return gerenciar(req, 201, async u => {
    if (!modoSimulado()) return indisponivel;
    const dados = simulacao.safeParse(await req.json().catch(() => null));
    if (!dados.success) return invalido;
    const { userId, eventoExterno, horarioOrigem, cenario } = dados.data;
    const r = await identificarFacial({ dispositivoId, userId, eventoExterno, horarioOrigem: new Date(horarioOrigem),
      simulado: true, operadorId: u.usuarioId });
    if ("error" in r) return r;
    const { acesso, repetido } = r;
    if (!repetido && acesso.resultado === "AUTORIZADO") {
      const estados = cenario === "PASSAGEM" ? ["ACIONADO", "PASSAGEM"] as const : [cenario];
      for (const estado of estados) {
        const e = await registrarEvidencia(dispositivoId, acesso.id, estado, true, u.usuarioId);
        if ("error" in e) return e;
      }
    }
    return { acessoId: acesso.id, resultado: acesso.resultado, repetido };
  });
}

export function reconciliar(req: Request, acessoId: string) {
  return gerenciar(req, 200, async u => {
    if (!modoSimulado()) return indisponivel;
    const dado = z.object({ estado: evidencia }).strict().safeParse(await req.json().catch(() => null));
    if (!dado.success) return invalido;
    const acesso = await prisma.acesso.findUnique({ where: { id: acessoId }, select: { dispositivoId: true } });
    if (!acesso?.dispositivoId) return { error: "Acesso não encontrado.", status: 404 };
    const r = await registrarEvidencia(acesso.dispositivoId, acessoId, dado.data.estado, true, u.usuarioId);
    return "error" in r ? r : { id: acessoId };
  });
}

export function podeVerFoto(u: AuthUser) {
  return u.permissoes.includes("acessar_painel_e_historico") &&
    u.permissoes.some(p => ["cadastrar_moradores_visitantes_prestadores", "gerenciar_contas_permissoes_pontos_dispositivos"].includes(p));
}

export function arquivoFoto(ref: string | null) {
  return ref && /^[\w-]{1,100}\.jpg$/.test(ref) ? ref : null;
}

export function historico(req: Request) {
  return responderConfiguracao(req, 200, async u => {
    const erro = requirePermission(u, "acessar_painel_e_historico");
    if (erro) return erro;
    const dados = filtros.safeParse(Object.fromEntries(new URL(req.url).searchParams));
    if (!dados.success) return invalido;
    const { pontoId, sentido, inicio, fim, take, cursor } = dados.data;
    const unidade = { select: { bloco: true, apartamento: true } };
    const registros = await prisma.acesso.findMany({
      where: { tipo: { in: ["FACIAL", "MANUAL"] }, pontoId, sentido,
        horarioOrigem: { gte: inicio, lte: fim } },
      take: take + 1, cursor: cursor ? { id: cursor } : undefined, skip: cursor ? 1 : 0,
      orderBy: [{ horarioRecebimento: "desc" }, { id: "desc" }],
      include: { ponto: { select: { nome: true } }, comando: true,
        atendimento: { select: { destinoServico: true, unidadeResponsavel: unidade } },
        pessoa: { select: { tipo: true, nome: true, cpfMascarado: true, fotoUrl: true, unidade } } },
    });
    const ids = registros.filter(a => !a.simulado && a.comando && !a.comando.acionadoEm).map(a => a.id);
    const observacoes = ids.length ? await prisma.auditoria.findMany({
      where: { entidade: "acessos", entidadeId: { in: ids }, acao: "RELE_OBSERVADO" },
      select: { entidadeId: true, criadoEm: true }, orderBy: { criadoEm: "desc" },
    }) : [];
    const rele = new Map(observacoes.map(o => [o.entidadeId, o.criadoEm.toISOString()]));
    const items = registros.slice(0, take).map(a => {
      const p = a.pessoa;
      const dest = p?.tipo === "MORADOR" ? p.unidade : a.atendimento?.unidadeResponsavel;
      const c = a.comando;
      const incerto = c?.estado === "PENDENTE" && Date.now() - c.criadoEm.getTime() > config.DEVICE_TIMEOUT_MS;
      return eventoDTO.parse({
        id: a.id, pontoId: a.pontoId, ponto: a.ponto.nome, dispositivoId: a.dispositivoId, origem: a.tipo,
        horarioOrigem: a.horarioOrigem.toISOString(), horarioRecebimento: a.horarioRecebimento.toISOString(),
        sentido: a.sentido, simulado: a.simulado, resultado: a.resultado, motivo: a.motivo,
        comando: incerto ? "INCERTO" : c?.estado ?? null, acionadoEm: c?.acionadoEm?.toISOString() ?? null,
        releObservadoEm: rele.get(a.id),
        passagemEm: c?.passagemEm?.toISOString() ?? null, foto: podeVerFoto(u) && !!arquivoFoto(a.fotoUrl ?? p?.fotoUrl ?? null),
        nome: p?.nome ?? null, tipo: p?.tipo ?? null, cpfMascarado: p?.tipo === "MORADOR" ? null : p?.cpfMascarado ?? null,
        bloco: dest?.bloco ?? null, apartamento: dest?.apartamento ?? null,
        destinoServico: p?.tipo === "PRESTADOR" ? a.atendimento?.destinoServico ?? "Destino não informado" : null,
      });
    });
    return { items, simulacaoAtiva: modoSimulado(), nextCursor: registros.length > take ? items.at(-1)?.id : undefined };
  });
}
