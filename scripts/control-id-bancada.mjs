import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { isIPv4 } from "node:net";
import { Buffer } from "node:buffer";
import { URL, URLSearchParams } from "node:url";
import process from "node:process";
import console from "node:console";
const { fetch, AbortSignal } = globalThis;

// Somente bancada isolada. O painel e o token interno permanecem no loopback.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (existsSync(".env")) process.loadEnvFile(".env");
const { host, ip, id } = JSON.parse(process.env.CONTROL_ID_BENCH || "{}");
const privada = end => isIPv4(end) && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(end);
if (!privada(host) || !privada(ip) || host === ip || !/^[a-z0-9_-]{1,80}$/i.test(id)) {
  throw new Error("Confira CONTROL_ID_BENCH");
}
const cfg = JSON.parse(process.env.CONTROL_ID_DEVICES || "{}")[id];
const alvo = JSON.parse(process.env.CONTROL_ID_PHOTO_TARGETS || "{}")[id];
if (!cfg?.token || !alvo || alvo.deviceId !== cfg.deviceId || new URL(alvo.url).hostname !== ip)
  throw new Error("Confira o vínculo entre a bancada e o terminal");
const rotas = new Map([
  ["/device_is_alive.fcgi", "conexao"], ["/session_is_valid.fcgi", "sessao"],
  ["/new_user_identified.fcgi", "identificacao"], ["/api/notifications/secbox", "secbox"],
]);
const negado = { result: { event: 6, portal_id: Number(cfg.portalId),
  actions: [], message: "Acesso negado" } };
const servidor = createServer({ maxHeaderSize: 4096, requestTimeout: 5000, headersTimeout: 5000 }, async (req, res) => {
  if (req.socket.remoteAddress !== ip) return req.destroy();
  const rota = req.url.split("?")[0].replace(/\/$/, "");
  const tipo = rotas.get(rota);
  const inicio = Date.now();
  const responder = (status, body) => {
    res.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body),
      "Cache-Control": "no-store", Connection: "close" });
    res.end(body);
  };
  if (req.method !== "POST" || !tipo) return responder(404, "");
  const leitura = tipo === "identificacao";
  if (leitura) {
    res.on("finish", () => console.log(new Date().toISOString(), "Resposta enviada em", Date.now() - inicio, "ms"));
    res.on("close", () => {
      if (!res.writableFinished) console.warn(new Date().toISOString(), "Terminal desconectado antes da resposta");
    });
  }
  function falha() {
    if (leitura) return responder(200, JSON.stringify(negado));
    if (rota === "/session_is_valid.fcgi") return responder(200, '{"session_is_valid":false}');
    responder(503, "");
  }
  try {
    const partes = [];
    let bytes = 0;
    for await (const parte of req) {
      if ((bytes += parte.length) > 8192) return responder(413, "");
      partes.push(parte);
    }
    const body = Buffer.concat(partes);
    const mime = req.headers["content-type"]?.split(";")[0].trim().toLowerCase();
    let naoIdentificado = false;
    if (leitura) {
      const f = new URLSearchParams(body.toString());
      naoIdentificado = f.get("event") === "3";
      const numero = key => /^\d{1,12}$/.test(f.get(key)) ? f.get(key) : null;
      console.log(new Date().toISOString(), "leitura", { event: numero("event"), leitor: numero("identifier_id"),
        portal: numero("portal_id"), uuid: /^[\w.:-]{1,100}$/.test(f.get("uuid") || ""),
        atraso: Math.floor(Date.now()/1000) - Number(numero("time")), formulario: mime === "application/x-www-form-urlencoded" });
    }
    const retorno = await fetch("http://127.0.0.1:3000/api/control-id/" + id + "/bancada", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(4500),
      headers: { "Content-Type": mime || "application/octet-stream", Authorization: "Bearer " + cfg.token,
        "X-Control-ID-Event": tipo }, body,
    });
    const texto = await retorno.text();
    if (!retorno.ok || leitura || tipo === "secbox") console.log(new Date().toISOString(), rota, retorno.status);
    if (!retorno.ok) return falha();
    if (leitura) {
      const { result } = JSON.parse(texto);
      if (naoIdentificado) {
        if (result?.event !== 3 || result.portal_id !== Number(cfg.portalId) ||
          !Array.isArray(result.actions) || result.actions.length !== 0) return falha();
        console.log(new Date().toISOString(), "Rosto não identificado, sem acionamento");
        return responder(200, texto);
      }
      if (result?.event !== 7 || result.portal_id !== Number(cfg.portalId) ||
        result.actions?.length !== 1 || result.actions[0]?.action !== "sec_box" ||
        result.actions[0].parameters !== "id=" + cfg.secBoxId + ", reason=1") return falha();
      if (res.destroyed) return;
      console.log(new Date().toISOString(), "Decisão autorizada");
    }
    responder(200, texto);
  } catch {
    console.warn(new Date().toISOString(), "Sem resposta válida do servidor");
    falha();
  }
});
servidor.maxConnections = 6;
servidor.setTimeout(6500, socket => socket.destroy());
servidor.listen(3000, host, () => console.log("Bancada Control iD", host));
