import { z } from "zod";
import { NextResponse } from "next/server";
import { requireAuth, addCorsHeaders, buildCorsResponse } from "@/lib/auth/middleware";
import { listarPessoas, criarPessoa } from "@/modules/pessoas/pessoa.service";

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
    const filtro = z.enum(["MORADOR", "VISITANTE", "PRESTADOR"]).optional().safeParse(url.searchParams.get("tipo") ?? undefined);
    if (!filtro.success) return addCorsHeaders(NextResponse.json({ error: "Tipo inválido" }, { status: 422 }), req);
    const tipo = filtro.data;

    const result = await listarPessoas({ cursor, take, tipo, usuario: auth!.user });
    const response = NextResponse.json(result, { status: "error" in result ? result.status : 200 });
    return addCorsHeaders(response, req);
  } catch {
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth(req);
    if (auth?.response) {
      return addCorsHeaders(auth.response, req);
    }

    const body = await req.json().catch(() => null);
    const result = await criarPessoa(body, auth!.user);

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
