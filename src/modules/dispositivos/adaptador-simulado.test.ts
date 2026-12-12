// @vitest-environment node
import { describe, expect, it } from "vitest";
import { interpretarEventoSimulado, testarAdaptadorSimulado } from "./adaptador-simulado";

describe("Adaptador simulado da Z04", () => {
  it("registra latência apenas quando o equipamento responde", async () => {
    const online = await testarAdaptadorSimulado("ONLINE");
    expect(online).toMatchObject({ estado: "ONLINE", acessivel: true });
    expect(online.latenciaMs).toBeGreaterThanOrEqual(0);
    expect(await testarAdaptadorSimulado("TIMEOUT")).toEqual({
      estado: "TIMEOUT", acessivel: false, latenciaMs: null,
    });
  });

  it.each([
    ["IDFACE", "ENTRADA_PEDESTRE", "FACIAL", "ENTRADA"],
    ["IDFACE_MAX", "SAIDA_PEDESTRE", "FACIAL", "SAIDA"],
    ["IDUHF", "ENTRADA_VEICULAR", "TAG", "ENTRADA"],
    ["IDUHF_LITE", "SAIDA_VEICULAR", "TAG", "SAIDA"],
    ["HIKVISION_LPR", "MISTO", "PLACA", "DESCONHECIDO"],
    ["SECBOX", "MISTO", "ATIVIDADE", "DESCONHECIDO"],
    ["OUTRO", "MISTO", "ATIVIDADE", "DESCONHECIDO"],
  ] as const)("interpreta %s no ponto %s", (dispositivo, ponto, tipo, sentido) => {
    expect(interpretarEventoSimulado(dispositivo, ponto)).toEqual({ tipo, sentido });
  });
});
