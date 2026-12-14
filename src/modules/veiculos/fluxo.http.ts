import { randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/middleware";
import { limitResponse } from "@/lib/rate-limit";
import { responderConfiguracao } from "@/modules/dispositivos/dispositivo.http";
import { listarEventos, registrarLeitura } from "@/modules/veicular/veicular.service";

export function historicoVeicular(req: Request) {
  return responderConfiguracao(req, 200, u =>
    listarEventos(Object.fromEntries(new URL(req.url).searchParams), u));
}

async function receber(req: Request, id: string, usuario: Parameters<typeof registrarLeitura>[2]) {
  if (req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    return { status: 415, error: "Envie JSON." };
  }
  const reader = req.body?.getReader();
  const partes: Uint8Array[] = [];
  let tamanho = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    tamanho += value.length;
    if (tamanho > 1_350_000) {
      await reader.cancel();
      return { status: 413, error: "Leitura excede o limite." };
    }
    partes.push(value);
  }
  let dados: unknown;
  try { dados = JSON.parse(Buffer.concat(partes).toString()); }
  catch { return { status: 422, error: "Leitura inválida." }; }
  return registrarLeitura(id, dados, usuario);
}

export function simularVeicular(req: Request, id: string) {
  return responderConfiguracao(req, 201, async u => {
    const erro = requirePermission(u, "gerenciar_contas_permissoes_pontos_dispositivos");
    if (erro) return erro;
    if (process.env["VEHICLE_DEVICES"] || (process.env["VEHICLE_SIMULATION"] ?? String(process.env.NODE_ENV !== "production")) !== "true") {
      return { status: 409, error: "Simulação veicular desativada." };
    }
    return receber(req, id, u);
  });
}

function autenticado(req: Request, id: string) {
  try {
    const tokens = z.record(z.string().min(32).max(256)).parse(JSON.parse(process.env["VEHICLE_DEVICES"] ?? "{}"));
    const token = tokens[id];
    if (!Object.hasOwn(tokens, id) || !token || Object.values(tokens).filter(t => t === token).length !== 1) return false;
    const esperado = Buffer.from("Bearer " + token);
    const recebido = Buffer.from(req.headers.get("authorization") ?? "");
    return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
  } catch { return false; }
}

export async function callbackVeicular(req: Request, id: string) {
  const falha = (status: number) => Response.json({
    error: "Leitura recusada.", code: "VEICULAR_" + status, requestId: randomUUID(),
  }, { status });
  if (!autenticado(req, id)) return falha(401);
  try {
    const limite = await limitResponse("veicular:" + id, 120, 60);
    if (limite) return limite;
    const r = await receber(req, id, null);
    if ("error" in r) return falha(r.status ?? 500);
    return Response.json({ id: r.evento.id, repetido: r.repetido }, { status: r.repetido ? 200 : 201 });
  } catch { return falha(503); }
}
