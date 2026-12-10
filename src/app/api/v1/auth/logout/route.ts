import { NextResponse } from "next/server";
import { logout } from "@/lib/auth/service";
import { setAuthCookies } from "@/lib/auth/cookies";
import { addCorsHeaders, buildCorsResponse, checkBrowserRequest, getTokenFromRequest, requestCookie } from "@/lib/auth/middleware";
import { verifyToken } from "@/lib/auth/jwt";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const OPTIONS = buildCorsResponse;

export async function POST(req: Request) {
  const denied = checkBrowserRequest(req);
  if (denied) return denied;
  try {
    const token = getTokenFromRequest(req);
    const payload = token ? await verifyToken(token) : null;
    await logout({ refreshToken: requestCookie(req, "refresh_token"), sessionId: payload?.sessionId });
    return addCorsHeaders(setAuthCookies(NextResponse.json({ ok: true })), req);
  } catch (error) {
    logger.error("Erro no logout", error as Error);
    return addCorsHeaders(NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 }), req);
  }
}
