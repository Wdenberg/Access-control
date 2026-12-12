import { buildCorsResponse } from "@/lib/auth/middleware";
import { executarContas } from "@/modules/identidade/contas.http";
import { paginaContasSchema } from "@/modules/identidade/contas.schema";
import { criarConta, listarContas } from "@/modules/identidade/contas.service";

export const runtime = "nodejs";
export const OPTIONS = buildCorsResponse;

export function GET(req: Request) {
  return executarContas(req, 200, async (usuario) => {
    const pagina = paginaContasSchema.safeParse(Object.fromEntries(new URL(req.url).searchParams));
    if (!pagina.success) return { error: "Paginação inválida", status: 422 };
    return listarContas(usuario, pagina.data.take, pagina.data.cursor);
  });
}

export function POST(req: Request) {
  return executarContas(req, 201, async (usuario) => criarConta(await req.json().catch(() => null), usuario));
}
