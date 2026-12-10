import { NextResponse } from "next/server";
import { addCorsHeaders, buildCorsResponse, requireAuth } from "@/lib/auth/middleware";
import { registrarLiberacaoManual } from "@/modules/atendimento/atendimento.service";

export const OPTIONS = buildCorsResponse;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if (auth?.response) return addCorsHeaders(auth.response, req);
  const { id } = await params;
  const body: unknown = await req.json().catch(() => null);
  const result = await registrarLiberacaoManual(id, body, auth!.user);
  return addCorsHeaders(NextResponse.json(result, { status: "error" in result ? result.status : 200 }), req);
}
