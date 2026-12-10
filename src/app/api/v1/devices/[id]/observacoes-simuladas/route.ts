import { NextResponse } from "next/server";
import { requireAuth, addCorsHeaders, buildCorsResponse } from "@/lib/auth/middleware";
import { registrarObservacao } from "@/modules/veiculos/observacao.service";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if ("response" in auth) return addCorsHeaders(auth.response, req);
  const result = await registrarObservacao((await params).id, await req.json().catch(() => null), auth.user);
  const status = "error" in result ? result.status : result.repetido ? 200 : 201;
  return addCorsHeaders(NextResponse.json(result, { status }), req);
}

export const OPTIONS = buildCorsResponse;
