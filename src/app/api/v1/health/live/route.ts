import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

export async function GET() {
  try {
    const response = NextResponse.json({
      status: "ok",
      service: "zartdomus",
      version: "0.1.0",
      environment: config.NODE_ENV,
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
    });

    response.headers.set("Cache-Control", "no-store, must-revalidate");
    return response;
  } catch (error) {
    logger.error("Health check live failed", error as Error);
    return NextResponse.json(
      {
        status: "error",
        service: "zartdomus",
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}