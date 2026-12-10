// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { redis } from "./redis";
import { checkRateLimit, RateLimitExceededError } from "./rate-limit";

vi.hoisted(() => {
  process.env["REDIS_URL"] = process.env["TEST_REDIS_URL"] || "redis://localhost:6379/15";
  process.env["JWT_SECRET"] = "segredo-ficticio-para-o-teste-de-redis";
  process.env["ENCRYPTION_KEY"] = "chave-ficticia-para-o-teste-de-redis";
  process.env["DATABASE_URL"] = "postgresql://localhost/zartdomus_test";
});

beforeAll(async () => { await redis.ping(); });
afterAll(() => { redis.disconnect(); });

it("T07 — uma tentativa concorrente passa e o contador real expira", async () => {
  const chave = `teste:${randomUUID()}`;
  const tentativas = await Promise.allSettled([
    checkRateLimit(chave, 1, 5),
    checkRateLimit(chave, 1, 5),
  ]);
  expect(tentativas.filter((tentativa) => tentativa.status === "fulfilled")).toHaveLength(1);
  const recusada = tentativas.find((tentativa) => tentativa.status === "rejected");
  expect(recusada?.reason).toBeInstanceOf(RateLimitExceededError);
  expect(recusada?.reason.retryAfter).toBeGreaterThan(0);
  await vi.waitFor(async () => {
    expect((await checkRateLimit(chave, 1, 5)).allowed).toBe(true);
  }, { timeout: 6500, interval: 200 });
}, 8000);