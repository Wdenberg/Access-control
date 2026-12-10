import { NextResponse } from "next/server";
import { findRefreshSessionId, refreshSession } from "@/lib/auth/service";
import { addCorsHeaders, buildCorsResponse, checkBrowserRequest, requestCookie } from "@/lib/auth/middleware";
import { setAuthCookies } from "@/lib/auth/cookies";
import { logger } from "@/lib/logger";
import { limitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const OPTIONS = buildCorsResponse;

export async function POST(req: Request) {
  const denied = checkBrowserRequest(req);
  if (denied) return denied;
  try {
    const refreshToken = requestCookie(req, "refresh_token");
    const sessionId = refreshToken ? await findRefreshSessionId(refreshToken) : null;
    if (sessionId && refreshToken) {
      const limited = await limitResponse(`auth:refresh:${sessionId}`, 20, 60);
      if (limited) return addCorsHeaders(limited, req);
      const pair = await refreshSession({ refreshToken });
      if (pair) return addCorsHeaders(setAuthCookies(NextResponse.json({ ok: true }), pair), req);
    }
    return addCorsHeaders(setAuthCookies(NextResponse.json({ error: "Sessão inválida ou expirada" }, { status: 401 })), req);
  } catch (error) {
    logger.error("Erro no refresh", error as Error);
    return addCorsHeaders(NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 }), req);
  }
}
