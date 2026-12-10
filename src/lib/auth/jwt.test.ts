// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken, verifyToken } from "./jwt";

const TEST_JWT_SECRET = "segredo-de-teste-jwt-com-mais-de-32-caracteres-123456";

vi.hoisted(() => {
  process.env["JWT_SECRET"] = "segredo-de-teste-jwt-com-mais-de-32-caracteres-123456";
  process.env["ENCRYPTION_KEY"] = "chave-de-criptografia-com-mais-de-32-caracteres-123456";
  process.env["DATABASE_URL"] = "postgresql://localhost:5432/zartdomus_test";
  process.env["REDIS_URL"] = process.env["REDIS_URL"] || "redis://localhost:6379";
  process.env["JWT_ACCESS_TTL"] = "900";
});

const inicio = Date.UTC(2026, 0, 1);
const operador = {
  usuarioId: "usuario-teste",
  email: "operador@example.invalid",
  papel: "operador",
  sessionId: "sessao-teste",
};

describe("T05 — validade do JWT de acesso", () => {
  beforeEach(() => {
    process.env["JWT_SECRET"] = TEST_JWT_SECRET;
    process.env["JWT_ACCESS_TTL"] = "900";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(inicio);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("aceita até o último segundo e expira exatamente aos 15 minutos", async () => {
    const token = await signAccessToken(operador);
    vi.setSystemTime(inicio + 899_000);
    expect(await verifyToken(token)).toMatchObject({
      usuarioId: operador.usuarioId,
      sessionId: operador.sessionId,
    });
    vi.setSystemTime(inicio + 900_000);
    expect(await verifyToken(token)).toBeNull();
  });
});