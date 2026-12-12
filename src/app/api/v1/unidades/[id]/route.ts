import { buildCorsResponse } from "@/lib/auth/middleware";
import { responderCadastro } from "@/modules/pessoas/cadastro.http";
import { atualizarUnidade } from "@/modules/unidades/unidade.service";

export const OPTIONS = buildCorsResponse;
export function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return responderCadastro(req, 200, async usuario =>
    atualizarUnidade((await ctx.params).id, await req.json().catch(() => null), usuario));
}
