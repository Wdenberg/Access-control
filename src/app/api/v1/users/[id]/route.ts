import { buildCorsResponse } from "@/lib/auth/middleware";
import { executarContas } from "@/modules/identidade/contas.http";
import { atualizarConta } from "@/modules/identidade/contas.service";

export const runtime = "nodejs";
export const OPTIONS = buildCorsResponse;

export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return executarContas(req, 200, async (usuario) => {
    const { id } = await params;
    return atualizarConta(id, await req.json().catch(() => null), usuario);
  });
}
