import { createHash } from "node:crypto";
import { isIP } from "node:net";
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

function stationAddress(value: string | null) {
  if (!value || value.includes("%")) return undefined;
  switch (isIP(value)) {
    case 4: return value;
    case 6: {
      const address = new URL(`http://[${value}]/`).hostname.slice(1, -1);
      // O mesmo cliente IPv4 também pode chegar mapeado em IPv6.
      return address.replace(/^::ffff:([a-f0-9]+):([a-f0-9]+)$/, (_, first: string, last: string) => {
        const high = parseInt(first, 16);
        const low = parseInt(last, 16);
        return [high >> 8, high & 255, low >> 8, low & 255].join(".");
      });
    }
    default: return undefined;
  }
}

export async function POST(req: Request) {
  const denied = checkBrowserRequest(req);
  if (denied) return denied;
  try {
    const ip = config.TRUST_PROXY_IP ? stationAddress(req.headers.get("x-real-ip")) : undefined;
    if (config.TRUST_PROXY_IP && !ip) {
      logger.error("Proxy de login com X-Real-IP ausente ou inválido");
      return addCorsHeaders(NextResponse.json({ error: "Identificação da estação indisponível" }, { status: 503 }), req);
    }
    const ipLimit = await limitResponse(`auth:login:ip:${ip ?? "local"}`, 10, 300);
    if (ipLimit) return addCorsHeaders(ipLimit, req);
    const parsed = loginSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return addCorsHeaders(NextResponse.json({ error: "Dados inválidos" }, { status: 422 }), req);
    const { email, senha } = parsed.data;
    const account = createHash("sha256").update(email).digest("hex");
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
