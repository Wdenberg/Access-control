import { NextResponse } from "next/server";
import { addCorsHeaders, requireAuth, type AuthUser } from "@/lib/auth/middleware";

export async function responderCadastro(req: Request, status: number, executar: (usuario: AuthUser) => Promise<object>) {
  try {
    const auth = await requireAuth(req);
    if (auth.response) return addCorsHeaders(auth.response, req);
    const resultado = await executar(auth.user);
    if ("error" in resultado && "status" in resultado && typeof resultado.status === "number") {
      return addCorsHeaders(NextResponse.json({ error: resultado.error }, { status: resultado.status }), req);
    }
    return addCorsHeaders(NextResponse.json(resultado, { status, headers: { "Cache-Control": "private, no-store" } }), req);
  } catch {
    return addCorsHeaders(NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 }), req);
  }
}
