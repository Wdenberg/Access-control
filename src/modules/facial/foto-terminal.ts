import { createHash } from "node:crypto";
import { request as http } from "node:http";
import { request as https } from "node:https";
import { z } from "zod";
import { config } from "@/lib/config";

const alvo = z.object({ url: z.string().url(), serial: z.string().min(1), deviceId: z.string().regex(/^\d+$/) });
type Alvo = z.infer<typeof alvo>;
export function destinoFoto(d: { id: string; numeroSerie: string | null;
  ponto: { enderecoIp: string | null; porta: number | null } }) {
  try {
    const t = alvo.parse(JSON.parse(process.env["CONTROL_ID_PHOTO_TARGETS"] || "{}")[d.id]);
    const u = new URL(t.url);
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password || u.pathname !== "/" ||
      u.search || u.hash || u.hostname !== d.ponto.enderecoIp || d.numeroSerie !== t.serial ||
      Number(u.port || (u.protocol === "https:" ? 443 : 80)) !== d.ponto.porta) return null;
    return t;
  } catch { return null; }
}

export class ErroTerminal extends Error {}

// Requisições diretas sem redirecionar ou registrar a URL com o token de sessão.
function post(url: URL, dados: object): Promise<unknown> {
  const binario = Buffer.isBuffer(dados);
  const corpo = binario ? dados : Buffer.from(JSON.stringify(dados));
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http)(url, {
      method: "POST", signal: AbortSignal.timeout(config.DEVICE_TIMEOUT_MS),
      headers: { "Content-Type": binario ? "application/octet-stream" : "application/json",
        "Content-Length": corpo.length },
    }, res => {
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new ErroTerminal(url.pathname === "/login.fcgi" ?
          "Falha no login. Confira o usuário e a senha do terminal." : "O terminal recusou a solicitação."));
      }
      let json = "";
      res.setEncoding("utf8");
      res.on("error", reject);
      res.on("data", parte => {
        json += parte;
        if (json.length > 65536) res.destroy(new Error("Resposta muito grande"));
      });
      res.on("end", () => {
        try { resolve(JSON.parse(json || "{}")); } catch (erro) { reject(erro); }
      });
    });
    req.on("error", reject);
    req.end(corpo);
  });
}

const numero = z.union([z.number().int().positive().safe().transform(String), z.string().regex(/^[1-9]\d{0,18}$/)]);
export async function enviarFoto(target: Alvo, conta: { login: string; password: string },
  pessoa: { id: string; nome: string }, foto: Buffer, validarId: (id: string) => Promise<void>, enviar = post) {
  const login = z.object({ session: z.string().min(1) }).safeParse(
    await enviar(new URL("/login.fcgi", target.url), conta));
  if (!login.success) throw new ErroTerminal("O terminal não iniciou a sessão.");
  const { session } = login.data;
  function executar(path: string, corpo: object, params: Record<string, string> = {}) {
    const url = new URL("/" + path + ".fcgi", target.url);
    url.search = new URLSearchParams({ session, ...params }).toString();
    return enviar(url, corpo);
  }
  try {
    const info = z.object({ serial: z.string(), device_id: numero }).parse(await executar("system_information", {}));
    if (info.serial !== target.serial || info.device_id !== target.deviceId)
      throw new ErroTerminal("O equipamento respondeu com outra identidade. Confira a configuração.");
    // Matrícula exclusiva e estável, sem usar CPF ou reaproveitar homônimos.
    const registration = "ZD" + createHash("sha256").update(pessoa.id).digest("hex").slice(0, 20);
    const { users } = z.object({ users: z.array(z.object({ id: numero, registration: z.string() })) })
      .parse(await executar("load_objects", { object: "users", fields: ["id", "registration"],
        where: { users: { registration } }, limit: 2 }));
    if (users.length > 1 || users.some(u => u.registration !== registration))
      throw new ErroTerminal("Matrícula ambígua no terminal. Verifique os cadastros.");
    const userId = users[0]?.id ?? z.object({ ids: z.tuple([numero]) }).parse(await executar("create_objects",
      { object: "users", values: [{ name: pessoa.nome, registration }] })).ids[0];
    await validarId(userId);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const resposta = z.object({ success: z.boolean().optional(), user_id: numero.nullish(),
      errors: z.array(z.unknown()).optional(), error: z.unknown().optional() }).parse(
      await executar("user_set_image", foto, { user_id: userId, match: "1", timestamp }));
    if (resposta.success === false || resposta.errors?.length || resposta.error)
      throw new ErroTerminal("Foto recusada. Confira iluminação, enquadramento e se o rosto já está cadastrado.");
    if (resposta.user_id && resposta.user_id !== userId)
      throw new ErroTerminal("O terminal retornou outro ID para a foto.");
    if (!resposta.success || !resposta.user_id) {
      const consulta = await executar("load_objects", { object: "users", fields: ["id", "registration", "image_timestamp"],
        where: { users: { registration } }, limit: 2 });
      const { users: [confirmado] } = z.object({ users: z.tuple([z.object({
        id: numero, registration: z.string(), image_timestamp: numero,
      })]) }).parse(consulta);
      if (confirmado.id !== userId || confirmado.registration !== registration || confirmado.image_timestamp !== timestamp)
        throw new ErroTerminal("O terminal não confirmou a gravação desta foto.");
    }
    return userId;
  } finally { await executar("logout", {}).catch(() => undefined); }
}
