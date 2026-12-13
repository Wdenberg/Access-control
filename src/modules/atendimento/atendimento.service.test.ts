import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registrarConfirmacao, registrarLiberacaoManual } from "./atendimento.service";

const tx = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  atendimento: { findUnique: vi.fn(), update: vi.fn() },
  pessoa: { findFirst: vi.fn() },
  ponto: { findFirst: vi.fn(), count: vi.fn() },
  liberacaoManual: { create: vi.fn() },
  auditoria: { create: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: (fn: (client: typeof tx) => unknown) => fn(tx) } }));

const operador = { usuarioId: "operador", nome: "Porteiro", email: "porteiro@example.invalid", papel: "porteiro",
  permissoes: ["registrar_confirmacao_morador", "liberar_manualmente_em_ponto", "liberar_manualmente_em_ponto:portao"] };
const entrada = { atendimentoId: "visita", motivo: "Atendimento na portaria" };
const agora = new Date("2025-08-01T14:00:00Z");
const fim = new Date("2025-08-01T14:05:00Z");
const visita = {
  status: "AUTORIZADO", confirmadoPor: "morador", confirmadoEm: agora, validadeInicio: agora, validadeFim: fim,
  unidadeResponsavel: { id: "unidade", ativa: true }, unidadeResponsavelId: "unidade",
  pontosElegiveis: ["portao"], liberacoes: [], pessoa: { tipo: "VISITANTE", ativo: true },
};
const confirmacao = { moradorId: "morador", unidadeResponsavelId: "unidade", canalConfirmacao: "interfone",
  pontosElegiveis: ["portao"], validadeFim: fim.toISOString() };

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(agora);
  tx.atendimento.findUnique.mockResolvedValue(visita);
  tx.atendimento.update.mockResolvedValue({ id: "visita" });
  tx.pessoa.findFirst.mockResolvedValue({ id: "morador" });
  tx.ponto.findFirst.mockResolvedValue({ id: "portao" });
  tx.ponto.count.mockResolvedValue(1);
});
afterEach(() => vi.useRealTimers());

describe.each(["VISITANTE", "PRESTADOR"])("T02 entrada manual de %s", tipo => {
  it.each(["AGUARDANDO_MORADOR", "NEGADO", "EXPIRADO", "CANCELADO"])("recusa estado %s", async status => {
    tx.atendimento.findUnique.mockResolvedValue({ ...visita, pessoa: { tipo, ativo: true }, status });
    expect(await registrarLiberacaoManual("portao", entrada, operador)).toMatchObject({ status: 409 });
    expect(tx.liberacaoManual.create).not.toHaveBeenCalled();
  });
  it("expira exatamente no fim da autorização", async () => {
    vi.setSystemTime(fim);
    tx.atendimento.findUnique.mockResolvedValue({ ...visita, pessoa: { tipo, ativo: true } });
    expect(await registrarLiberacaoManual("portao", entrada, operador)).toMatchObject({ status: 409 });
    expect(tx.atendimento.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "EXPIRADO" }) }));
    expect(tx.liberacaoManual.create).not.toHaveBeenCalled();
  });
  it("registra uma intenção válida e audita o operador", async () => {
    tx.atendimento.findUnique.mockResolvedValue({ ...visita, pessoa: { tipo, ativo: true } });
    expect(await registrarLiberacaoManual("portao", entrada, operador)).toEqual({ ok: true });
    expect(tx.liberacaoManual.create).toHaveBeenCalledOnce();
    expect(tx.auditoria.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ usuarioId: "operador" }) }));
  });
});

it("T02 exige o escopo concedido ao operador", async () => {
  const semEscopo = { ...operador, permissoes: ["liberar_manualmente_em_ponto"] };
  expect(await registrarLiberacaoManual("portao", entrada, semEscopo)).toMatchObject({ status: 403 });
  expect(tx.liberacaoManual.create).not.toHaveBeenCalled();
});

describe("T03 confirmação por chegada", () => {
  beforeEach(() => tx.atendimento.findUnique.mockResolvedValue({ ...visita, status: "AGUARDANDO_MORADOR" }));
  it.each([
    { validadeFim: undefined },
    { validadeFim: agora.toISOString() },
    { pontosElegiveis: [] },
    { canalConfirmacao: " " },
  ])("exige canal, validade futura e entradas elegíveis para aprovar (%j)", async campos => {
    expect(await registrarConfirmacao("visita", { ...confirmacao, ...campos }, operador)).toMatchObject({ status: 422 });
    expect(tx.atendimento.update).not.toHaveBeenCalled();
  });
  it("valida morador ativo na unidade previamente registrada e audita o operador separadamente", async () => {
    await registrarConfirmacao("visita", confirmacao, operador);
    expect(tx.pessoa.findFirst).toHaveBeenCalledWith({ where: { id: "morador", tipo: "MORADOR", ativo: true, unidadeId: "unidade", unidade: { ativa: true } } });
    expect(tx.atendimento.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ confirmadoPor: "morador" }) }));
    expect(tx.auditoria.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ usuarioId: "operador" }) }));
  });
  it("recusa mudança da unidade responsável", async () => {
    expect(await registrarConfirmacao("visita", { ...confirmacao, unidadeResponsavelId: "outra" }, operador)).toMatchObject({ status: 403 });
    expect(tx.atendimento.update).not.toHaveBeenCalled();
  });
  it("recusa confirmador sem vínculo ativo", async () => {
    tx.pessoa.findFirst.mockResolvedValue(null);
    expect(await registrarConfirmacao("visita", confirmacao, operador)).toMatchObject({ status: 403 });
    expect(tx.atendimento.update).not.toHaveBeenCalled();
  });
  it("registra negativa sem gerar janela de acesso", async () => {
    await registrarConfirmacao("visita", { ...confirmacao, decisao: "NEGADO" }, operador);
    expect(tx.atendimento.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "NEGADO", pontosElegiveis: [], validadeFim: null }) }));
  });
});
