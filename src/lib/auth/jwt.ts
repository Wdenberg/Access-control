import { jwtVerify, SignJWT } from "jose";
import { config } from "@/lib/config";

interface Identity {
  usuarioId: string;
  email: string;
  papel: string;
  sessionId: string;
}

function secret() {
  return new TextEncoder().encode(config.JWT_SECRET);
}

export function signAccessToken(payload: Identity, sessionExpiresAt?: Date) {
  const expiresAt = Math.min(
    Math.floor(Date.now() / 1000) + config.JWT_ACCESS_TTL,
    sessionExpiresAt ? Math.floor(sessionExpiresAt.getTime() / 1000) : Infinity,
  );
  return new SignJWT({ ...payload, tipo: "access" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(config.JWT_ISSUER)
    .setAudience(config.JWT_AUDIENCE)
    .setSubject(payload.usuarioId)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(secret());
}

export async function verifyToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, secret(), {
      algorithms: ["HS256"],
      issuer: config.JWT_ISSUER,
      audience: config.JWT_AUDIENCE,
      requiredClaims: ["exp", "sub"],
    });
    if (payload["tipo"] !== "access" || typeof payload.sub !== "string" ||
        payload["usuarioId"] !== payload.sub || typeof payload["sessionId"] !== "string") {
      return null;
    }
    return { usuarioId: payload.sub, sessionId: payload["sessionId"], tipo: "access" as const };
  } catch {
    return null;
  }
}
