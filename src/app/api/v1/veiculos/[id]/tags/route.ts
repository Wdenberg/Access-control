import { NextResponse } from "next/server";
import { requireAuth, addCorsHeaders, buildCorsResponse } from "@/lib/auth/middleware";
import { cadastrarTag } from "@/modules/veiculos/veiculo.service";

export const runtime = "nodejs";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const auth = await requireAuth(req);
    if ("response" in auth) {
      return addCorsHeaders(auth.response, req);
    }

    const body = await req.json().catch(() => null);
    const result = await cadastrarTag(
      { ...body, veiculoId: id },
      auth.user
    );

    if ("error" in result) {
      return addCorsHeaders(
        NextResponse.json({ error: result.error }, { status: result.status || 400 }),
        req
      );
    }

    const response = NextResponse.json(result, { status: 201 });
    return addCorsHeaders(response, req);
  } catch {
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}

export const OPTIONS = buildCorsResponse;
