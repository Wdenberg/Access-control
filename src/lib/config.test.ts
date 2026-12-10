import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getConfig, resetConfig, canShowSwagger, isDevelopment, isProduction, isTest } from "./config";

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

describe("Environment Configuration", () => {
  it("respeita flags explicitamente desativadas em desenvolvimento", () => {
    setEnv({
      NODE_ENV: "development",
      DATABASE_URL: "postgresql://localhost/zartdomus_test",
      JWT_SECRET: "segredo-ficticio-para-o-teste-de-configuracao",
      ENCRYPTION_KEY: "chave-ficticia-para-o-teste-de-configuracao",
      ENABLE_SWAGGER: "false",
      ENABLE_DEBUG_ENDPOINTS: "false",
    });

    expect(canShowSwagger()).toBe(false);
    expect(getConfig().ENABLE_DEBUG_ENDPOINTS).toBe(false);
  });

  it("deve carregar todas as variáveis com valores de desenvolvimento", () => {
    setEnv({
      NODE_ENV: "development",
      APP_URL: "http://localhost:3000",
      APP_PORT: "3000",
      TZ: "America/Sao_Paulo",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/zartdomus?schema=public",
      REDIS_URL: "redis://localhost:6379",
      JWT_SECRET: "dev-secret-key-change-in-production-min-32-chars-long",
      JWT_ISSUER: "zartdomus",
      JWT_AUDIENCE: "zartdomus-portaria",
      JWT_ACCESS_TTL: "900",
      JWT_REFRESH_TTL: "604800",
      ENCRYPTION_KEY: "dev-encryption-key-32-bytes-base64=",
      BCRYPT_ROUNDS: "12",
      MEDIA_DIR: "./data/media",
      MAX_UPLOAD_SIZE: "10485760",
      DEVICE_TIMEOUT_MS: "5000",
      DEVICE_HEALTH_INTERVAL_MS: "30000",
      LOG_LEVEL: "debug",
      LOG_FORMAT: "json",
      ENABLE_SWAGGER: "true",
      ENABLE_DEBUG_ENDPOINTS: "true",
    });

    const config = getConfig();

    expect(config.NODE_ENV).toBe("development");
    expect(config.APP_URL).toBe("http://localhost:3000");
    expect(config.APP_PORT).toBe(3000);
    expect(config.DATABASE_URL).toContain("postgresql://");
    expect(config.REDIS_URL).toBe("redis://localhost:6379");
    expect(config.JWT_SECRET.length).toBeGreaterThanOrEqual(32);
    expect(config.JWT_ACCESS_TTL).toBe(900);
    expect(config.JWT_REFRESH_TTL).toBe(604800);
    expect(config.LOG_LEVEL).toBe("debug");
    expect(config.ENABLE_SWAGGER).toBe(true);

    expect(isDevelopment()).toBe(true);
    expect(isProduction()).toBe(false);
    expect(isTest()).toBe(false);
    expect(canShowSwagger()).toBe(true);
  });

  it("deve bloquear Swagger em produção mesmo com flag", () => {
    setEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/zartdomus",
      JWT_SECRET: "a-very-long-secret-key-that-is-at-least-32-chars",
      ENCRYPTION_KEY: "a-very-long-encryption-key-32-bytes",
      ENABLE_SWAGGER: "true",
    });

    const _config = getConfig();

    expect(isProduction()).toBe(true);
    expect(canShowSwagger()).toBe(false);
  });

  it("deve usar valores padrão para variáveis opcionais", () => {
    setEnv({
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/zartdomus_test",
      JWT_SECRET: "test-secret-key-that-is-at-least-32-chars-long",
      ENCRYPTION_KEY: "test-encryption-key-32-bytes-base64=",
    });

    const config = getConfig();

    expect(config.APP_URL).toBe("http://localhost:3000");
    expect(config.TZ).toBe("America/Sao_Paulo");
    expect(config.BCRYPT_ROUNDS).toBe(12);
    expect(config.MAX_UPLOAD_SIZE).toBe(10485760);
    expect(config.ENABLE_SWAGGER).toBe(false);
    expect(config.ENABLE_DEBUG_ENDPOINTS).toBe(false);
  });
});
