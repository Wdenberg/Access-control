import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { cookieSecure } from "./middleware";

interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiraEm: Date;
}

export function setAuthCookies(response: NextResponse, pair?: TokenPair) {
  const remaining = pair ? Math.max(0, Math.floor((pair.expiraEm.getTime() - Date.now()) / 1000)) : 0;
  const opts = { httpOnly: true, secure: cookieSecure(), sameSite: "lax" as const };
  response.cookies.set("access_token", pair?.accessToken ?? "", {
    ...opts, path: "/", maxAge: Math.min(remaining, config.JWT_ACCESS_TTL),
  });
  response.cookies.set("refresh_token", pair?.refreshToken ?? "", {
    ...opts, path: "/api/v1/auth", maxAge: remaining,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
