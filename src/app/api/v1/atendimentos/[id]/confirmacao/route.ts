import { NextResponse } from "next/server";
import { requireAuth, addCorsHeaders, buildCorsResponse } from "@/lib/auth/middleware";
import { registrarConfirmacao } from "@/modules/atendimento/atendimento.service";

export const runtime = "nodejs";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const auth = await requireAuth(req);
    if (auth?.response) {
      return addCorsHeaders(auth.response, req);
    }

    const body = await req.json().catch(() => null);
    const result = await registrarConfirmacao(id, body, auth!.user);

    if ("error" in result) {
      return addCorsHeaders(
        NextResponse.json({ error: result.error }, { status: result.status || 400 }),
        req
      );
    }

    const response = NextResponse.json(result, { status: "error" in result ? result.status : 200 });
    return addCorsHeaders(response, req);
  } catch {
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}

export const OPTIONS = buildCorsResponse;
