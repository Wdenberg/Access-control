import { NextResponse } from "next/server";
import { requireAuth, addCorsHeaders, isCorsPreflight } from "@/lib/auth/middleware";
import { listarAuditoria } from "@/modules/auditoria/auditoria.service";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const cursor = url.searchParams.get("cursor") || undefined;
    const take = Math.min(parseInt(url.searchParams.get("take") || "20"), 100);
    const entidade = url.searchParams.get("entidade") || undefined;

    const auth = await requireAuth(req);
    if (auth?.response) {
      return addCorsHeaders(auth.response, req);
    }

    const result = await listarAuditoria({ cursor, take, entidade, usuario: auth!.user });
    const response = NextResponse.json(result);
    return addCorsHeaders(response, req);
  } catch (error) {
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}

export async function OPTIONS(req: Request) {
  if (isCorsPreflight(req)) {
    return new NextResponse(null, { status: 204 });
  }
  return NextResponse.json({ error: "Método não permitido" }, { status: 405 });
}