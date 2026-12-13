// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callback, modoSimulado } from "./control-id";

const { identificar, limitar } = vi.hoisted(() => ({ identificar: vi.fn(), limitar: vi.fn() }));
vi.mock("./facial.service", () => ({ identificarFacial: identificar }));
vi.mock("@/lib/rate-limit", () => ({ limitResponse: limitar }));

const max = { token: "x".repeat(32), deviceId: "11", portalId: "1", identifierId: "123", secBoxId: "65793" };
const agora = 1_800_000_000;
const dados = {
  uuid: "ficticio-1", device_id: max.deviceId, portal_id: max.portalId, identifier_id: max.identifierId,
  event: "7", user_id: "9223372036854775807", time: String(agora),
};

function identificarMax(campos: Partial<typeof dados> = {}, body?: string) {
  return callback(new Request("http://localhost/callback", {
    method: "POST", headers: { Authorization: "Bearer " + max.token },
    body: body ?? new URLSearchParams({ ...dados, ...campos }),
  }), "max", "identificacao");
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(agora * 1000);
  vi.stubEnv("CONTROL_ID_DEVICES", JSON.stringify({ max }));
  identificar.mockResolvedValue({ acesso: { resultado: "AUTORIZADO" }, repetido: false });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("T09/T11 — contrato do callback Pro", () => {
  it("preserva o ID de 64 bits na decisão e no JSON da resposta e identifica a SecBox", async () => {
    const resposta = await identificarMax();
    expect(resposta.status).toBe(200);
    const corpo = await resposta.text();
    expect(corpo).toContain('"user_id":9223372036854775807');
    expect(JSON.parse(corpo).result).toMatchObject({ event: 7, actions: [
      { action: "sec_box", parameters: "id=65793, reason=1" },
    ] });
    expect(identificar).toHaveBeenCalledWith({ dispositivoId: "max", eventoExterno: dados.uuid,
      userId: dados.user_id, horarioOrigem: new Date(agora * 1000), simulado: false });
    expect(limitar).toHaveBeenCalledWith("control-id:max", 120, 60);
  });

  it.each([-31, 31])("rejeita leitura com diferença de %i s antes da decisão", async segundos => {
    expect((await identificarMax({ time: String(agora + segundos) })).status).toBe(422);
    expect(identificar).not.toHaveBeenCalled();
  });

  it("aceita a espera por autorização somente no leitor configurado, com horário local e ID positivo", async () => {
    const local = { event: "8", time: String(agora - 10800), user_id: "3" };
    expect((await identificarMax({ event: "8" })).status).toBe(422);
    vi.stubEnv("CONTROL_ID_DEVICES", JSON.stringify({ max: { ...max, eventoIdentificado: "8", fusoMinutos: -180 } }));
    for (const campos of [{ event: "7" }, { user_id: "0" }, { time: String(agora - 10831) }]) {
      expect((await identificarMax({ ...local, ...campos })).status).toBe(422);
    }
    expect(identificar).not.toHaveBeenCalled();
    const r = await identificarMax(local);
    expect((await r.json()).result.event).toBe(7);
    expect(identificar).toHaveBeenCalledWith(expect.objectContaining({
      userId: "3", horarioOrigem: new Date(agora * 1000), simulado: false,
    }));
    identificar.mockResolvedValueOnce({ acesso: { resultado: "AUTORIZADO" }, repetido: true });
    expect((await (await identificarMax(local)).json()).result.actions).toEqual([]);
  });

  it("recusa MIME inválido, tamanho excessivo, uuid vazio, ID fora de faixa e evento incompatível", async () => {
    expect((await identificarMax({}, "texto")).status).toBe(415);
    expect((await identificarMax({}, "x".repeat(8193))).status).toBe(413);
    for (const campos of [{ uuid: "" }, { user_id: "9223372036854775808" }, { event: "6" }]) {
      expect((await identificarMax(campos)).status).toBe(422);
    }
    expect(identificar).not.toHaveBeenCalled();
  });

  it("usa o ID 0 apenas internamente e devolve rosto não identificado sem cartão ou ação", async () => {
    identificar.mockResolvedValueOnce({ acesso: { resultado: "NAO_CADASTRADO" }, repetido: false });
    expect((await (await identificarMax({ event: "3" })).json()).result).toEqual({
      event: 3, portal_id: 1, message: "Rosto não identificado", actions: [],
    });
    expect(identificar).toHaveBeenCalledWith(expect.objectContaining({ userId: "0" }));
  });

  it("preserva a negativa de um rosto identificado sem permissão", async () => {
    identificar.mockResolvedValueOnce({ acesso: { resultado: "NEGADO" }, repetido: false });
    expect((await (await identificarMax()).json()).result).toEqual({ event: 6, actions: [] });
  });

  it("falha de configuração ou chave compartilhada bloqueia callback e simulação", async () => {
    for (const config of ["{", JSON.stringify({ max, outro: { ...max, deviceId: "12" } })]) {
      vi.stubEnv("CONTROL_ID_DEVICES", config);
      expect(modoSimulado()).toBe(false);
      expect((await identificarMax()).status).toBe(401);
    }
    expect(identificar).not.toHaveBeenCalled();
  });

  it("falha na persistência retorna 503 sem ação", async () => {
    identificar.mockRejectedValueOnce(new Error("PostgreSQL indisponível"));
    const resposta = await identificarMax();
    expect(resposta.status).toBe(503);
    expect((await resposta.json()).result.actions).toEqual([]);
  });
});
