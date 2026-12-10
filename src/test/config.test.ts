import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getConfig, resetConfig, canShowSwagger, isDevelopment, isProduction, isTest } from "@/lib/config";

const originalEnv = process.env;

beforeEach(() => {
  resetConfig();
});

afterEach(() => {
  process.env = originalEnv;
  vi.restoreAllMocks();
  resetConfig();
});

function setEnv(vars: Record<string, string>) {
  process.env = { ...originalEnv, ...vars } as NodeJS.ProcessEnv;
}

describe("Config", () => {
  it("deve carregar configuração válida", () => {
    setEnv({
      NODE_ENV: "development",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/zartdomus",
      JWT_SECRET: "a-very-long-secret-key-that-is-at-least-32-characters",
      ENCRYPTION_KEY: "a-very-long-encryption-key-32-bytes",
    });

    const config = getConfig();

    expect(config.NODE_ENV).toBe("development");
    expect(config.DATABASE_URL).toBe("postgresql://postgres:postgres@localhost:5432/zartdomus");
    expect(config.JWT_SECRET).toBe("a-very-long-secret-key-that-is-at-least-32-characters");
    expect(config.APP_PORT).toBe(3000);
  });

  it("deve usar valores padrão quando não definidos", () => {
    setEnv({
      NODE_ENV: "development",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/zartdomus",
      JWT_SECRET: "a-very-long-secret-key-that-is-at-least-32-characters",
      ENCRYPTION_KEY: "a-very-long-encryption-key-32-bytes",
    });

    const config = getConfig();

    expect(config.APP_URL).toBe("http://localhost:3000");
    expect(config.TZ).toBe("America/Sao_Paulo");
    expect(config.BCRYPT_ROUNDS).toBe(12);
    expect(config.LOG_LEVEL).toBe("info");
  });

  it("deve identificar ambiente de desenvolvimento", () => {
    setEnv({
      NODE_ENV: "development",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/zartdomus",
      JWT_SECRET: "a-very-long-secret-key-that-is-at-least-32-characters",
      ENCRYPTION_KEY: "a-very-long-encryption-key-32-bytes",
    });

    expect(isDevelopment()).toBe(true);
    expect(isProduction()).toBe(false);
    expect(isTest()).toBe(false);
  });

  it("deve identificar ambiente de produção", () => {
    setEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/zartdomus",
      JWT_SECRET: "a-very-long-secret-key-that-is-at-least-32-characters",
      ENCRYPTION_KEY: "a-very-long-encryption-key-32-bytes",
    });

    expect(isDevelopment()).toBe(false);
    expect(isProduction()).toBe(true);
    expect(isTest()).toBe(false);
  });

  it("deve permitir Swagger apenas em desenvolvimento com flag", () => {
    setEnv({
      NODE_ENV: "development",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/zartdomus",
      JWT_SECRET: "a-very-long-secret-key-that-is-at-least-32-characters",
      ENCRYPTION_KEY: "a-very-long-encryption-key-32-bytes",
      ENABLE_SWAGGER: "true",
    });

    expect(canShowSwagger()).toBe(true);
  });

  it("deve bloquear Swagger em produção", () => {
    setEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/zartdomus",
      JWT_SECRET: "a-very-long-secret-key-that-is-at-least-32-characters",
      ENCRYPTION_KEY: "a-very-long-encryption-key-32-bytes",
      ENABLE_SWAGGER: "true",
    });

    expect(canShowSwagger()).toBe(false);
  });

  it("deve falhar com JWT_SECRET muito curto", () => {
    setEnv({
      NODE_ENV: "development",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/zartdomus",
      JWT_SECRET: "short",
      ENCRYPTION_KEY: "a-very-long-encryption-key-32-bytes",
    });

    expect(() => getConfig()).toThrow();
  });
});