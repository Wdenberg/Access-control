import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";
import { parse } from "yaml";
import { canShowSwagger } from "@/lib/config";
import { requireAuth, requirePermission } from "@/lib/auth/middleware";

export async function autorizarDocumentacao(req: Request) {
  if (!canShowSwagger()) return NextResponse.json({ error: "Documentação indisponível" }, { status: 404 });
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const erro = requirePermission(auth.user, "gerenciar_contas_permissoes_pontos_dispositivos");
  return erro ? NextResponse.json({ error: erro.error }, { status: erro.status }) : null;
}

export async function servirContrato(req: Request, formato: "yaml" | "json") {
  const erro = await autorizarDocumentacao(req);
  if (erro) return erro;
  const yaml = await readFile(join(process.cwd(), "src/app/api/v1/openapi/openapi.yaml"), "utf8");
  const headers = { "Cache-Control": "private, no-store" };
  return formato === "json"
    ? NextResponse.json(parse(yaml), { headers })
    : new NextResponse(yaml, { headers: { ...headers, "Content-Type": "application/yaml" } });
}
