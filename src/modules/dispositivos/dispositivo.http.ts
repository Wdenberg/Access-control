import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { addCorsHeaders, requireAuth, type AuthUser } from "@/lib/auth/middleware";

const paginacao = z.object({
  take: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});

export function lerPagina(req: Request) {
  const params = new URL(req.url).searchParams;
  return paginacao.safeParse({ take: params.get("take") ?? undefined, cursor: params.get("cursor") || undefined });
}

export async function responderConfiguracao(
  req: Request,
  statusSucesso: number,
  executar: (usuario: AuthUser) => Promise<object>,
) {
  const requestId = randomUUID();
  const responderErro = (error: unknown, status: number, headers?: Headers) =>
    addCorsHeaders(NextResponse.json({ error, code: "CONFIG_" + status, requestId }, { status, headers }), req);

  try {
    const auth = await requireAuth(req);
    if (auth.response) {
      const { error } = await auth.response.json();
      return responderErro(error, auth.response.status, auth.response.headers);
    }
    const resultado = await executar(auth.user);
    if ("error" in resultado && "status" in resultado && typeof resultado.status === "number") {
      return responderErro(resultado.error, resultado.status);
    }
    const status = "repetido" in resultado && resultado.repetido ? 200 : statusSucesso;
    return addCorsHeaders(NextResponse.json(resultado, { status, headers: { "Cache-Control": "private, no-store" } }), req);
  } catch {
    return responderErro("Erro interno do servidor", 500);
  }
}
