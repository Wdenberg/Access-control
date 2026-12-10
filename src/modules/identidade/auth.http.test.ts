// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as entrar } from "@/app/api/v1/auth/login/route";
import { GET as emitirCsrf } from "@/app/api/v1/auth/csrf/route";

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

async function preSessao() {
  const resposta = await emitirCsrf(new Request(`${origem}/api/v1/auth/csrf`));
  const cookie = resposta.headers.get("set-cookie")!.split(";")[0];
  const { csrfToken } = await resposta.json();
  return { Cookie: cookie, "X-CSRF-Token": csrfToken };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("T06 e T07 — HTTP de autenticação", () => {
  it("recusa mutação sem proteção pré-sessão", async () => {
    expect((await entrar(requisicao({}))).status).toBe(403);
    expect(login).not.toHaveBeenCalled();
  });

  it("recusa origem externa mesmo com token de proteção pré-sessão", async () => {
    const csrf = await preSessao();
    const headers: Record<string, string> ={
      Origin: "https://externo.invalid",
     "X-CSRF-Token": String(csrf["X-CSRF-Token"]?? ""),
     ...(csrf.Cookie ? { Cookie: String(csrf.Cookie) } : {}),
    }
    expect((await entrar(requisicao(headers))).status).toBe(403);
    expect(login).not.toHaveBeenCalled();
  });

  it("retorna 503 e preserva a conta quando Redis está indisponível", async () => {
    evalRedis.mockRejectedValue(new Error("Redis indisponível no teste"));
    const sessao = await preSessao();
    const headers: Record<string, string> = {
      Origin: origem,
      "X-CSRF-Token": String(sessao["X-CSRF-Token"]?? ""),
      ...(sessao.Cookie ? { Cookie: String(sessao.Cookie) } : {}),
    }
    expect((await entrar(requisicao(headers))).status).toBe(503);
    expect(login).not.toHaveBeenCalled();
  });
});