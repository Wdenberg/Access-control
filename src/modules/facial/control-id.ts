import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { limitResponse } from "@/lib/rate-limit";
import { evidencia, evento, identificador } from "./facial.schema";
import { identificarFacial, registrarEvidencia } from "./facial.service";

const dispositivo = z.object({
  deviceId: identificador, portalId: identificador, secBoxId: identificador,
  identifierId: z.string().regex(/^\d{1,10}$/), token: z.string().min(32).max(256),
  eventoIdentificado: z.enum(["7", "8"]).default("7"),
  fusoMinutos: z.number().int().min(-720).max(840).default(0),
  secBoxFisicaId: identificador.optional(),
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
  time: z.string().regex(/^\d{10}$/), event: z.enum(["3", "7", "8"]), identifier_id: z.string(),
});
const monitor = z.object({ uuid: evento, estado: evidencia }).strict();
const secbox = z.object({
  device_id: identificador,
  secbox: z.object({ id: identificador, open: z.boolean() }),
  time: z.number().int().positive().optional(),
  event: z.object({ uuid: evento, type: z.number().int(), name: z.string(), time: z.number().int() }).optional(),
});

export function lerSecBox(raw: string) {
  // Node 22 fornece o texto original do inteiro antes de perder precisão em Number.
  const json = JSON.parse(raw, (key, value, ctx?: { source?: string }) =>
    (key === "device_id" || key === "id") && typeof value === "number" ? ctx?.source : value);
  return secbox.safeParse(json);
}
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

export async function callback(req: Request, id: string, tipo: "identificacao" | "evidencia" | "conexao" | "sessao" | "secbox") {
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
    if (tipo === "secbox") {
      if (mime !== "application/json") return negar(415);
      let dados: ReturnType<typeof lerSecBox>;
      try { dados = lerSecBox(raw); } catch { return negar(422); }
      if (!dados.success) return negar(422);
      const { device_id, secbox, event } = dados.data;
      if (device_id !== cfg.deviceId || (secbox.id !== cfg.secBoxId && secbox.id !== cfg.secBoxFisicaId))
        return negar(403);
      if (!secbox.open) return new Response(null);
      if (!event) {
        // Alguns Max só informam o estado do relé e o horário, sem UUID.
        // Preserve a observação separada do comando confirmado por identificador.
        if (!cfg.secBoxFisicaId || !dados.data.time) return negar(422);
        const agora = Date.now();
        const instante = (dados.data.time - cfg.fusoMinutos * 60) * 1000;
        if (agora - instante > 5000 || instante - agora > 1000) return negar(422);
        const { prisma } = await import("@/lib/prisma");
        const candidatos = await prisma.acesso.findMany({
          where: { dispositivoId: id, simulado: false, tipo: "FACIAL", resultado: "AUTORIZADO",
            processadoEm: { gte: new Date(instante - 3000), lt: new Date(instante + 1000) },
            comando: { isNot: null } },
          select: { id: true }, take: 2,
        });
        const [unico] = candidatos;
        if (!unico || candidatos.length !== 1) return new Response(null);
        const registro = "rele:" + id + ":" + instante;
        await prisma.auditoria.createMany({ skipDuplicates: true, data: [{
          id: registro, entidade: "acessos", entidadeId: unico.id, acao: "RELE_OBSERVADO",
          criadoEm: new Date(instante), depois: { dispositivoId: id, secBoxId: secbox.id, associacao: "HORARIO" },
        }] });
        return new Response(null);
      }
      if (event.type !== 1 || event.name !== "OPEN") return new Response(null);
      const instante = (event.time - cfg.fusoMinutos * 60) * 1000;
      if (Math.abs(Date.now() - instante) > 30000) return negar(422);
      const { prisma } = await import("@/lib/prisma");
      const acesso = await prisma.acesso.findUnique({
        where: { dispositivoId_simulado_eventoExterno: { dispositivoId: id, simulado: false, eventoExterno: event.uuid } },
        select: { id: true, resultado: true, horarioOrigem: true },
      });
      if (!acesso || acesso.resultado !== "AUTORIZADO" || Math.abs(instante - acesso.horarioOrigem.getTime()) > 30000)
        return negar(404);
      const r = await registrarEvidencia(id, acesso.id, "ACIONADO", false);
      return "error" in r ? negar(r.status) : new Response(null);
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
    if (f.event !== "3" && (f.event !== cfg.eventoIdentificado || f.user_id === "0")) return negar(422);
    // Alguns firmwares codificam o relógio local como segundos desde a época.
    const horarioOrigem = new Date((Number(f.time) - cfg.fusoMinutos * 60) * 1000);
    if (Math.abs(Date.now() - horarioOrigem.getTime()) > 30000) return negar(422);
    const r = await identificarFacial({ dispositivoId: id, eventoExterno: f.uuid, horarioOrigem,
      userId: f.event === "3" ? "0" : f.user_id, simulado: false });
    if ("error" in r) return negar(r.status);
    // O ID 0 representa ausência de identificação somente na consulta interna.
    if (f.event === "3") {
      return new Response('{"result":{"event":3,"portal_id":' + f.portal_id +
        ',"message":"Rosto não identificado","actions":[]}}',
        { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    }
    if (r.repetido || r.acesso.resultado !== "AUTORIZADO") return negar(200);
    // IDs decimais já validados. Serializar como inteiros sem arredondamento por Number.
    const actions = [{ action: "sec_box", parameters: "id=" + cfg.secBoxId + ", reason=1" }];
    const nome = JSON.stringify(r.primeiroNome ?? "");
    return new Response('{"result":{"event":7,"user_id":' + f.user_id + ',"user_name":' + nome +
      ',"user_image":false,"message":"Acesso autorizado","portal_id":' +
      f.portal_id + ',"actions":' + JSON.stringify(actions) + '}}',
      { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch { return negar(503); }
}
