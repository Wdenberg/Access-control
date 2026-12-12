import { buildCorsResponse } from "@/lib/auth/middleware";
import { responderCadastro } from "@/modules/pessoas/cadastro.http";
import { atualizarPessoa } from "@/modules/pessoas/pessoa.service";

export const OPTIONS = buildCorsResponse;
export function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return responderCadastro(req, 200, async usuario =>
    atualizarPessoa((await ctx.params).id, await req.json().catch(() => null), usuario));
}
