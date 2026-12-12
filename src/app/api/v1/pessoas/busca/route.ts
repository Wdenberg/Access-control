import { buildCorsResponse } from "@/lib/auth/middleware";
import { responderCadastro } from "@/modules/pessoas/cadastro.http";
import { buscaPessoaSchema } from "@/modules/pessoas/pessoa.schema";
import { listarPessoas } from "@/modules/pessoas/pessoa.service";

export const OPTIONS = buildCorsResponse;
export function POST(req: Request) {
  return responderCadastro(req, 200, async usuario => {
    const parsed = buscaPessoaSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return { error: "Filtro inválido", status: 422 };
    return listarPessoas({ ...parsed.data, usuario });
  });
}
