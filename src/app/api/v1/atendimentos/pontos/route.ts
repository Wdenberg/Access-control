import { NextResponse } from "next/server";
import { addCorsHeaders, buildCorsResponse, requireAuth } from "@/lib/auth/middleware";
import { listarPontosDeEntrada } from "@/modules/atendimento/atendimento.service";

export const OPTIONS = buildCorsResponse;

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (auth.response) return addCorsHeaders(auth.response, req);
  const result = await listarPontosDeEntrada(auth.user);
  return addCorsHeaders(NextResponse.json(result, { status: "error" in result ? result.status : 200 }), req);
}
