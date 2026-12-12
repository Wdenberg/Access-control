type Metodo = "GET" | "POST" | "PATCH";

export class ErroApi extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
}

async function resposta<T>(r: Response): Promise<T> {
  const dados = await r.json();
  if (!r.ok) throw new ErroApi(r.status, dados.error ?? "Falha ao consultar o servidor.");
  return dados;
}

async function enviar(path: string, method: Metodo, body?: unknown) {
  const headers = new Headers();
  if (method !== "GET") {
    const r = await fetch("/api/v1/auth/csrf", { cache: "no-store" });
    const { csrfToken } = await resposta<{ csrfToken: string }>(r);
    headers.set("X-CSRF-Token", csrfToken);
    if (body !== undefined) headers.set("Content-Type", "application/json");
  }
  return fetch("/api/v1" + path, {
    method, headers, cache: "no-store", credentials: "same-origin", body: JSON.stringify(body),
  });
}

let renovacao: Promise<boolean> | undefined;
let renovacaoIncerta = false;
async function renovar() {
  if (renovacaoIncerta) return false;
  if (renovacao) return renovacao;
  async function executar() {
    const sessao = await enviar("/auth/me", "GET");
    if (sessao.status !== 401) return sessao.ok;
    try {
      const refresh = await enviar("/auth/refresh", "POST");
      if (refresh.status >= 500) renovacaoIncerta = true;
      return refresh.ok;
    } catch {
      renovacaoIncerta = true;
      return false;
    }
  }
  async function serializar(): Promise<boolean> {
    if (navigator.locks) return await navigator.locks.request("zartdomus-refresh", executar);
    return executar();
  }
  renovacao = serializar()
    .finally(() => { renovacao = undefined; });
  return renovacao;
}

export async function api<T>(path: string, method: Metodo = "GET", body?: unknown): Promise<T> {
  let r = await enviar(path, method, body);
  const login = path === "/auth/login";
  if (r.status === 401 && !login && path !== "/auth/logout") {
    if (await renovar()) r = await enviar(path, method, body);
    if (r.status === 401) window.dispatchEvent(new Event("sessao-expirada"));
  }
  if (login && r.ok) renovacaoIncerta = false;
  return resposta<T>(r);
}

export function mensagemErro(erro: unknown) {
  return erro instanceof Error ? erro.message : "Não foi possível concluir a operação.";
}

