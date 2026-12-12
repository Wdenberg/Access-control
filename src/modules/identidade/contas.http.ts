import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { addCorsHeaders, requireAuth, requirePermission, type AuthUser } from "@/lib/auth/middleware";
import { gestao } from "./contas.schema";

export async function executarContas(
  req: Request,
  status: number,
  operacao: (usuario: AuthUser) => Promise<object>,
) {
  const requestId = randomUUID();
  try {
    const auth = await requireAuth(req);
    if (auth.response) {
      const { status, headers } = auth.response;
      const { error } = await auth.response.json();
      const response = NextResponse.json({ error, code: "CONTA_" + status, requestId }, { status, headers });
      response.headers.set("Cache-Control", "private, no-store");
      return addCorsHeaders(response, req);
    }
    const resultado = requirePermission(auth.user, gestao) ?? await operacao(auth.user);
    const falha = "error" in resultado && "status" in resultado && typeof resultado.status === "number";
    const response = falha
      ? NextResponse.json({ error: resultado.error, code: "CONTA_" + resultado.status, requestId }, { status: Number(resultado.status) })
      : NextResponse.json(resultado, { status });
    response.headers.set("Cache-Control", "private, no-store");
    return addCorsHeaders(response, req);
  } catch {
    return addCorsHeaders(NextResponse.json({ error: "Erro interno do servidor", code: "CONTA_500", requestId }, { status: 500 }), req);
  }
}
