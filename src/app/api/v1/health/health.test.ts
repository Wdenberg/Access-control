// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as live } from "./live/route";
import { GET as ready } from "./ready/route";

const { database, redis } = vi.hoisted(() => ({ database: vi.fn(), redis: vi.fn() }));
vi.mock("@/lib/config", () => ({ config: { NODE_ENV: "test" } }));
vi.mock("@/lib/prisma", () => ({ default: { $queryRaw: database } }));
vi.mock("@/lib/redis", () => ({ checkRedisConnection: redis }));

beforeEach(() => {
  vi.resetAllMocks();
  database.mockResolvedValue([{ value: 1 }]);
  redis.mockResolvedValue(true);
});

describe("Z01 — sondas de saúde", () => {
  it("responde à sonda de atividade independentemente de PostgreSQL e Redis", async () => {
    const response = await live();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "ok" });
    expect(database).not.toHaveBeenCalled();
    expect(redis).not.toHaveBeenCalled();
  });

  it("responde pronto quando os dois serviços estão disponíveis", async () => {
    const response = await ready();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "ready" });
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it.each(["database", "redis"])("retorna 503 quando %s está indisponível", async (dependencia) => {
    if (dependencia === "database") database.mockRejectedValue(new Error("banco de teste indisponível"));
    else redis.mockResolvedValue(false);
    const response = await ready();
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ status: "not_ready", checks: { [dependencia]: { healthy: false } } });
  });
});