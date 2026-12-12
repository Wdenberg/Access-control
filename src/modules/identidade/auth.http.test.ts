// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OPTIONS, POST as entrar } from "@/app/api/v1/auth/login/route";
import { GET as emitirCsrf } from "@/app/api/v1/auth/csrf/route";
import { resetConfig } from "@/lib/config";
import { logger } from "@/lib/logger";

const origem = "http://localhost:3000";
const { login, evalRedis } = vi.hoisted(() => {
  process.env["APP_URL"] = "http://localhost:3000";
  process.env["JWT_SECRET"] = "segredo-ficticio-para-os-testes-http";
  process.env["ENCRYPTION_KEY"] = "chave-ficticia-para-os-testes-http";
  process.env["DATABASE_URL"] = "postgresql://localhost/zartdomus_test";
  return { login: vi.fn(), evalRedis: vi.fn() };
});

vi.mock("@/lib/redis", () => ({ redis: { eval: evalRedis } }));
vi.mock("@/lib/auth/service", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/auth/service")>(),
  login,
}));

function requisicao(headers: Record<string, string>) {
  return new Request(`${origem}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origem, ...headers },
    body: JSON.stringify({ email: "operador@example.invalid", senha: "senha-ficticia" }),
  });
}

async function preSessao(): Promise<Record<string, string>> {
  const resposta = await emitirCsrf(new Request(`${origem}/api/v1/auth/csrf`));
  const cookie = resposta.headers.get("set-cookie")!.split(";")[0];
  const { csrfToken } = await resposta.json() as { csrfToken: string };
  if (!cookie) throw new Error("Pré-sessão sem cookie");
  return { Cookie: cookie, "X-CSRF-Token": csrfToken };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("TRUST_PROXY_IP", "false");
  vi.stubEnv("CORS_ORIGINS", "https://estacao.example.invalid");
  resetConfig();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  resetConfig();
});

describe("T06 e T07 — HTTP de autenticação", () => {
  it("aceita o preflight da origem configurada com credenciais e Vary: Origin", () => {
    const origin = "https://estacao.example.invalid";
    const resposta = OPTIONS(new Request(origem + "/api/v1/auth/login", {
      method: "OPTIONS", headers: { Origin: origin, "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type, X-CSRF-Token" },
    }));
    expect(resposta.status).toBe(204);
    expect(resposta.headers.get("Access-Control-Allow-Origin")).toBe(origin);
    expect(resposta.headers.get("Access-Control-Allow-Credentials")).toBe("true");
    expect(resposta.headers.get("Vary")?.toLowerCase().split(/,\s*/)).toContain("origin");
  });

  it("recusa mutação sem proteção pré-sessão", async () => {
    expect((await entrar(requisicao({}))).status).toBe(403);
    expect(login).not.toHaveBeenCalled();
  });

  it("recusa origem externa mesmo com token de proteção pré-sessão", async () => {
    const csrf = await preSessao();
    const resposta = await entrar(requisicao({ ...csrf, Origin: "https://externo.invalid" }));
    expect(resposta.status).toBe(403);
    expect(resposta.headers.has("Access-Control-Allow-Origin")).toBe(false);
    expect(login).not.toHaveBeenCalled();
  });

  it("retorna 503 e preserva a conta quando Redis está indisponível", async () => {
    evalRedis.mockRejectedValue(new Error("Redis indisponível no teste"));
    expect((await entrar(requisicao(await preSessao()))).status).toBe(503);
    expect(login).not.toHaveBeenCalled();
  });

  it.each([undefined, "estacao.invalid", "192.0.2.7, 192.0.2.8", "192.0.2.7:443", "999.0.0.1"])(
    "registra a falha e retorna 503 para X-Real-IP inválido do proxy (%s)", async (ip) => {
      vi.stubEnv("TRUST_PROXY_IP", "true");
      resetConfig();
      const registro = vi.spyOn(logger, "error");
      const headers = await preSessao();
      if (ip) headers["X-Real-IP"] = ip;
      expect((await entrar(requisicao(headers))).status).toBe(503);
      expect(registro).toHaveBeenCalled();
      expect(evalRedis).not.toHaveBeenCalled();
      expect(login).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["true", "2001:0db8:0000:0000:0000:0000:0000:000a", "2001:db8::a"],
    ["false", "192.0.2.7", "192.0.2.8"],
  ])("agrupa a estação conforme a configuração TRUST_PROXY_IP=%s", async (confiar, primeiro, segundo) => {
    vi.stubEnv("TRUST_PROXY_IP", confiar);
    resetConfig();
    evalRedis.mockResolvedValue([1, 300]);
    login.mockRejectedValue(new Error("Credenciais inválidas"));
    const csrf = await preSessao();
    for (const ip of [primeiro, segundo]) {
      expect((await entrar(requisicao({ ...csrf, "X-Real-IP": ip }))).status).toBe(401);
    }
    const estacoes = evalRedis.mock.calls.filter((args) => args[3] === 300);
    expect(estacoes).toHaveLength(2);
    expect(estacoes[0]?.[2]).toBe(estacoes[1]?.[2]);
  });
});
