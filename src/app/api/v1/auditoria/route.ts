import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth, addCorsHeaders, buildCorsResponse } from "@/lib/auth/middleware";
import { listarAuditoria } from "@/modules/auditoria/auditoria.service";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const cursor = url.searchParams.get("cursor") || undefined;
    const take = z.coerce.number().int().min(1).max(100).safeParse(url.searchParams.get("take") ?? 20);
    const entidade = url.searchParams.get("entidade") || undefined;

    const auth = await requireAuth(req);
    if (auth?.response) {
      return addCorsHeaders(auth.response, req);
    }

    if (!take.success) return addCorsHeaders(NextResponse.json({ error: "Limite inválido" }, { status: 422 }), req);
    const result = await listarAuditoria({ cursor, take: take.data, entidade, usuario: auth.user });
    const response = NextResponse.json(result, {
      status: "error" in result ? result.status : 200,
      headers: { "Cache-Control": "private, no-store" },
    });
    return addCorsHeaders(response, req);
  } catch {
    return addCorsHeaders(NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 }), req);
  }
}

export const OPTIONS = buildCorsResponse;
