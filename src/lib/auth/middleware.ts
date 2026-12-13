import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { getSessionFromToken } from "./service";
import { limitResponse } from "@/lib/rate-limit";

export interface AuthUser {
  usuarioId: string;
  nome: string;
  email: string;
  papel: string;
  permissoes: string[];
}

export function requestCookie(req: Request, name: string) {
  const part = req.headers.get("cookie")?.split(";").map((v) => v.trim()).find((v) => v.startsWith(name + "="));
  return part?.slice(name.length + 1);
}

export function getTokenFromRequest(req: Request) {
  return requestCookie(req, "access_token") ?? req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
}

export function cookieSecure() {
  const url = new URL(config.APP_URL);
  return config.NODE_ENV === "production" || url.protocol !== "http:" ||
    !["127.0.0.1", "[::1]", "localhost"].includes(url.hostname);
}

function allowedOrigin(origin: string | null) {
  return !!origin && (origin === new URL(config.APP_URL).origin || config.CORS_ORIGINS.includes(origin));
}

function csrfSignature(nonce: string) {
  return createHmac("sha256", config.JWT_SECRET).update("csrf:" + nonce).digest("hex");
}

function validCsrf(token?: string) {
  if (!token || !/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(token)) return false;
  return timingSafeEqual(Buffer.from(token.slice(65)), Buffer.from(csrfSignature(token.slice(0, 64))));
}

export function csrfResponse(req: Request) {
  const denied = checkBrowserRequest(req);
  if (denied) return denied;
  let csrfToken = requestCookie(req, "csrf_token");
  if (!csrfToken || !validCsrf(csrfToken)) {
    const nonce = randomBytes(32).toString("hex");
    csrfToken = nonce + "." + csrfSignature(nonce);
  }
  const response = NextResponse.json({ csrfToken }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set("csrf_token", csrfToken, { sameSite: "lax", httpOnly: true, secure: cookieSecure(), path: "/" });
  return addCorsHeaders(response, req);
}

export function checkBrowserRequest(req: Request) {
  const origin = req.headers.get("origin");
  const mutation = !["GET", "HEAD", "OPTIONS"].includes(req.method);
  if ((origin || mutation) && !allowedOrigin(origin)) {
    return addCorsHeaders(NextResponse.json({ error: "Origem inválida" }, { status: 403 }), req);
  }
  if (mutation) {
    const token = requestCookie(req, "csrf_token");
    if (!validCsrf(token) || req.headers.get("x-csrf-token") !== token) {
      return addCorsHeaders(NextResponse.json({ error: "Token CSRF inválido" }, { status: 403 }), req);
    }
  }
  return null;
}

export function requirePermission(user: Pick<AuthUser, "permissoes">, permissao: string) {
  return user.permissoes.includes(permissao) ? null : { error: "Permissão insuficiente", status: 403 as const };
}

export async function requireAuth(req: Request): Promise<
  { user: AuthUser; response?: never } | { user?: never; response: NextResponse }
> {
  const denied = checkBrowserRequest(req);
  if (denied) return { response: denied };
  const token = getTokenFromRequest(req);
  const user = token ? await getSessionFromToken(token) : null;
  if (!user) return { response: NextResponse.json({ error: "Sessão inválida ou expirada" }, { status: 401 }) };
  const limited = await limitResponse(`api:usuario:${user.usuarioId}`, 120, 60);
  if (limited) return { response: limited };
  return { user };
}

export function addCorsHeaders(response: NextResponse | undefined, req: Request): NextResponse {
  const target = response ?? NextResponse.json({ error: "Origem inválida" }, { status: 403 });
  const origin = req.headers.get("origin");
  if (origin && allowedOrigin(origin)) {
    target.headers.set("Access-Control-Allow-Origin", origin);
    target.headers.set("Access-Control-Allow-Credentials", "true");
  }
  if (!target.headers.get("vary")?.split(",").some((v) => v.trim().toLowerCase() === "origin")) {
    target.headers.append("Vary", "Origin");
  }
  return target;
}

export function isCorsPreflight(req: Request) {
  return req.method === "OPTIONS" && req.headers.has("access-control-request-method");
}

export function buildCorsResponse(req: Request) {
  const methods = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
  const headers = ["content-type", "x-csrf-token", "authorization"];
  const requested = (req.headers.get("access-control-request-headers") ?? "")
    .split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
  const ok = isCorsPreflight(req) && allowedOrigin(req.headers.get("origin")) &&
    methods.includes(req.headers.get("access-control-request-method") ?? "") &&
    requested.every((header) => headers.includes(header));
  const response = new NextResponse(null, { status: ok ? 204 : 403 });
  if (ok) {
    response.headers.set("Access-Control-Allow-Methods", methods.join(", "));
    response.headers.set("Access-Control-Allow-Headers", headers.join(", "));
  }
  return addCorsHeaders(response, req);
}
