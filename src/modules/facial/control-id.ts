import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { limitResponse } from "@/lib/rate-limit";
import { evidencia, evento, identificador } from "./facial.schema";
import { identificarFacial, registrarEvidencia } from "./facial.service";

const dispositivo = z.object({
  deviceId: identificador, portalId: identificador, secBoxId: identificador,
  identifierId: z.string().regex(/^\d{1,10}$/), token: z.string().min(32).max(256),
}).strict();

export function configuracao(id: string) {
  try {
    const dispositivos = z.record(dispositivo).parse(JSON.parse(process.env["CONTROL_ID_DEVICES"] ?? "{}"));
    const item = dispositivos[id];
    if (Object.hasOwn(dispositivos, id) && item &&
        Object.values(dispositivos).filter(d => d.token === item.token).length === 1) return item;
  } catch { /* Configuração inválida impede autenticação. */ }
}

export { modoSimulado } from "./modo";

const leitura = z.object({
  device_id: identificador, portal_id: identificador, uuid: evento,
  user_id: z.union([identificador, z.literal("0")]).default("0"),
  time: z.string().regex(/^\d{10}$/), event: z.enum(["3", "7"]), identifier_id: z.string(),
});
const monitor = z.object({ uuid: evento, estado: evidencia }).strict();
const negar = (status: number) => Response.json({ result: { event: 6, actions: [] } }, { status });

async function corpo(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) return "";
  const buf = new Uint8Array(8192);
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new TextDecoder().decode(buf.subarray(0, n));
    if (n + value.length > buf.length) { await reader.cancel(); return null; }
    buf.set(value, n);
    n += value.length;
  }
}

export async function callback(req: Request, id: string, tipo: "identificacao" | "evidencia" | "conexao" | "sessao") {
  const cfg = configuracao(id);
  if (!cfg) return negar(401);
  const recebido = Buffer.from(req.headers.get("authorization") ?? "");
  const esperado = Buffer.from("Bearer " + cfg.token);
  if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) return negar(401);
  try {
    const limite = await limitResponse("control-id:" + id, 120, 60);
    if (limite) return limite;
    const mime = req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    const raw = await corpo(req);
    if (raw === null) return negar(413);
    if (tipo === "conexao" || tipo === "sessao") {
      if (tipo === "conexao") {
        if (mime !== "application/json") return negar(415);
        let json: unknown;
        try { json = JSON.parse(raw); } catch { return negar(422); }
        if (!z.object({ access_logs: z.number().int().nonnegative() }).safeParse(json).success) return negar(422);
      }
      const { prisma } = await import("@/lib/prisma");
      const atual = await prisma.dispositivo.updateMany({
        where: { id, tipo: "IDFACE_MAX", ativo: true, ponto: { ativo: true } },
        data: { ultimaComunicacao: new Date() },
      });
      if (!atual.count) return negar(403);
      return tipo === "conexao" ? new Response(null) : Response.json({ session_is_valid: true });
    }
    if (tipo === "evidencia") {
      if (mime !== "application/json") return negar(415);
      let json: unknown;
      try { json = JSON.parse(raw); } catch { return negar(422); }
      const dado = monitor.safeParse(json);
      if (!dado.success) return negar(422);
      const { prisma } = await import("@/lib/prisma");
      const acesso = await prisma.acesso.findUnique({
        where: { dispositivoId_simulado_eventoExterno: { dispositivoId: id, simulado: false, eventoExterno: dado.data.uuid } },
        select: { id: true },
      });
      if (!acesso) return negar(404);
      const r = await registrarEvidencia(id, acesso.id, dado.data.estado, false);
      return "error" in r ? negar(r.status) : Response.json({ recebido: true });
    }
    if (mime !== "application/x-www-form-urlencoded") return negar(415);
    const form = new URLSearchParams(raw);
    if (new Set(form.keys()).size !== form.size) return negar(422);
    const dado = leitura.safeParse(Object.fromEntries(form));
    if (!dado.success) return negar(422);
    const f = dado.data;
    if (f.device_id !== cfg.deviceId || f.portal_id !== cfg.portalId ||
        f.identifier_id !== cfg.identifierId) return negar(403);
    const horarioOrigem = new Date(Number(f.time) * 1000);
    if (Math.abs(Date.now() - horarioOrigem.getTime()) > 30000) return negar(422);
    const r = await identificarFacial({ dispositivoId: id, eventoExterno: f.uuid, horarioOrigem,
      userId: f.event === "7" ? f.user_id : "0", simulado: false });
    if ("error" in r) return negar(r.status);
    if (r.repetido || r.acesso.resultado !== "AUTORIZADO") return negar(200);
    // IDs decimais já validados. Serializar como inteiros sem arredondamento por Number.
    const actions = [{ action: "sec_box", parameters: "id=" + cfg.secBoxId + ", reason=1" }];
    return new Response('{"result":{"event":7,"user_id":' + f.user_id + ',"portal_id":' +
      f.portal_id + ',"actions":' + JSON.stringify(actions) + '}}',
      { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch { return negar(503); }
}
