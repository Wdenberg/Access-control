import { z } from "zod";
import { NextResponse } from "next/server";
import { requireAuth, addCorsHeaders, buildCorsResponse } from "@/lib/auth/middleware";
import { criarUnidade, listarUnidades } from "@/modules/unidades/unidade.service";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req);
    if (auth?.response) {
      return addCorsHeaders(auth.response, req);
    }
    const url = new URL(req.url);
    const cursor = url.searchParams.get("cursor") || undefined;
    const limite = z.coerce.number().int().min(1).max(100).safeParse(url.searchParams.get("take") ?? 20);
    if (!limite.success) return addCorsHeaders(NextResponse.json({ error: "Limite inválido" }, { status: 422 }), req);
    const take = limite.data;

    const result = await listarUnidades({ cursor, take, usuario: auth!.user });

    const response = NextResponse.json(result, { status: "error" in result ? result.status : 200 });
    return addCorsHeaders(response, req);
  } catch {
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if (auth?.response) return addCorsHeaders(auth.response, req);
  const result = await criarUnidade(await req.json().catch(() => null), auth!.user);
  return addCorsHeaders(NextResponse.json(result, { status: "error" in result ? result.status : 201 }), req);
}

export const OPTIONS = buildCorsResponse;
