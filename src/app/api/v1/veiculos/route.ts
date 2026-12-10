import { NextResponse } from "next/server";
import { requireAuth, addCorsHeaders, buildCorsResponse } from "@/lib/auth/middleware";
import { listarVeiculos, criarVeiculo } from "@/modules/veiculos/veiculo.service";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const placa = url.searchParams.get("placa") || undefined;

    const auth = await requireAuth(req);
    if ("response" in auth) {
      return addCorsHeaders(auth.response, req);
    }

    const cursor = url.searchParams.get("cursor") || undefined;
    const take = Number(url.searchParams.get("take") ?? "20");
    if (!Number.isInteger(take) || take < 1 || take > 100) {
      return addCorsHeaders(NextResponse.json({ error: "take deve estar entre 1 e 100" }, { status: 422 }), req);
    }
    const result = await listarVeiculos({ cursor, take, placa, usuario: auth.user });
    const response = NextResponse.json(result, { status: "error" in result ? result.status : 200 });
    return addCorsHeaders(response, req);
  } catch {
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth(req);
    if ("response" in auth) {
      return addCorsHeaders(auth.response, req);
    }

    const body = await req.json().catch(() => null);
    const result = await criarVeiculo(body, auth.user);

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
