import { NextResponse } from "next/server";
import { addCorsHeaders, buildCorsResponse, requireAuth } from "@/lib/auth/middleware";

export const runtime = "nodejs";
export const OPTIONS = buildCorsResponse;

export async function GET(req: Request) {
  const { user, response } = await requireAuth(req);
  if (response) return addCorsHeaders(response, req);
  return addCorsHeaders(NextResponse.json({
    usuario: { id: user.usuarioId, nome: user.nome, email: user.email, papel: user.papel },
    permissoes: user.permissoes,
  }, { headers: { "Cache-Control": "no-store" } }), req);
}
