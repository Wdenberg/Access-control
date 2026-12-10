import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { login } from "@/lib/auth/service";
import { setAuthCookies } from "@/lib/auth/cookies";
import { addCorsHeaders, buildCorsResponse, checkBrowserRequest } from "@/lib/auth/middleware";
import { loginSchema } from "@/modules/identidade/auth.schema";
import { logger } from "@/lib/logger";
import { limitResponse } from "@/lib/rate-limit";
import { config } from "@/lib/config";

export const runtime = "nodejs";
export const OPTIONS = buildCorsResponse;

export async function POST(req: Request) {
  const denied = checkBrowserRequest(req);
  if (denied) return denied;
  try {
    const ip = config.TRUST_PROXY_IP ? req.headers.get("x-real-ip") ?? undefined : undefined;
    const ipLimit = await limitResponse(`auth:login:ip:${ip ?? "local"}`, 10, 300);
    if (ipLimit) return addCorsHeaders(ipLimit, req);
    const parsed = loginSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return addCorsHeaders(NextResponse.json({ error: "Dados inválidos" }, { status: 422 }), req);
    const { email, senha } = parsed.data;
    const account = createHash("sha256").update(email.toLowerCase()).digest("hex");
    const accountLimit = await limitResponse(`auth:login:conta:${account}`, 5, 900);
    if (accountLimit) return addCorsHeaders(accountLimit, req);
    const pair = await login({ email, senha, ip, userAgent: req.headers.get("user-agent") ?? undefined });
    return addCorsHeaders(setAuthCookies(NextResponse.json({ usuario: pair.usuario }), pair), req);
  } catch (error) {
    if (error instanceof Error && error.message === "Credenciais inválidas") {
      return addCorsHeaders(NextResponse.json({ error: error.message }, { status: 401 }), req);
    }
    logger.error("Erro no login", error as Error);
    return addCorsHeaders(NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 }), req);
  }
}
