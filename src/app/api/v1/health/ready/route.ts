import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { logger } from "@/lib/logger";
import prisma from "@/lib/prisma";
import { checkRedisConnection } from "@/lib/redis";

export const runtime = "nodejs";

async function checkDatabase(): Promise<{ healthy: boolean; latency?: number; error?: string }> {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { healthy: true, latency: Date.now() - start };
  } catch (error) {
    return { healthy: false, error: (error as Error).message };
  }
}

export async function GET() {
  try {
    const [dbCheck, redisCheck] = await Promise.all([
      checkDatabase(),
      checkRedisConnection(),
    ]);

    const allHealthy = dbCheck.healthy && redisCheck;
    const status = allHealthy ? "ready" : "not_ready";

    const response = NextResponse.json(
      {
        status,
        service: "zartdomus",
        version: "0.1.0",
        environment: config.NODE_ENV,
        timestamp: new Date().toISOString(),
        checks: {
          database: {
            healthy: dbCheck.healthy,
            latencyMs: dbCheck.latency,
            error: dbCheck.error,
          },
          redis: {
            healthy: redisCheck,
          },
        },
      },
      { status: allHealthy ? 200 : 503 }
    );

    response.headers.set("Cache-Control", "no-store, must-revalidate");
    return response;
  } catch (error) {
    logger.error("Health check ready failed", error as Error);
    return NextResponse.json(
      {
        status: "error",
        service: "zartdomus",
        timestamp: new Date().toISOString(),
        checks: {
          database: { healthy: false, error: "Check failed" },
          redis: { healthy: false, error: "Check failed" },
        },
      },
      { status: 503 }
    );
  }
}