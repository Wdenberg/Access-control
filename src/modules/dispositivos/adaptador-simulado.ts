import { setTimeout as aguardar } from "node:timers/promises";
import type { DispositivoTipo, PontoTipo, Sentido } from "@prisma/client";

const prazoSimuladoMs = 100;

export async function testarAdaptadorSimulado(cenario: "ONLINE" | "TIMEOUT") {
  // O cenário sem resposta percorre o mesmo caminho de cancelamento por prazo.
  const controller = new AbortController();
  const limite = setTimeout(() => controller.abort(), prazoSimuladoMs);
  const inicio = performance.now();
  try {
    await aguardar(cenario === "ONLINE" ? 1 : prazoSimuladoMs * 2, undefined, { signal: controller.signal });
    return { estado: "ONLINE" as const, acessivel: true, latenciaMs: Math.round(performance.now() - inicio) };
  } catch (error) {
    if (!controller.signal.aborted) throw error;
    return { estado: "TIMEOUT" as const, acessivel: false, latenciaMs: null };
  } finally {
    clearTimeout(limite);
  }
}

const tiposEvento: Record<DispositivoTipo, string> = {
  IDFACE: "FACIAL", IDFACE_MAX: "FACIAL", IDUHF_LITE: "TAG", IDUHF: "TAG",
  HIKVISION_LPR: "PLACA", SECBOX: "ATIVIDADE", OUTRO: "ATIVIDADE",
};

export function interpretarEventoSimulado(dispositivo: DispositivoTipo, ponto: PontoTipo) {
  const sentido: Sentido = ponto.startsWith("ENTRADA") ? "ENTRADA" : ponto.startsWith("SAIDA") ? "SAIDA" : "DESCONHECIDO";
  return { tipo: tiposEvento[dispositivo], sentido };
}
