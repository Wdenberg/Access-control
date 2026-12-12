import { buildCorsResponse } from "@/lib/auth/middleware";
import { lerPagina, responderConfiguracao } from "@/modules/dispositivos/dispositivo.http";
import { listarPontos, criarPonto } from "@/modules/dispositivos/dispositivo.service";

export const runtime = "nodejs";

export function GET(req: Request) {
  return responderConfiguracao(req, 200, async (usuario) => {
    const pagina = lerPagina(req);
    if (!pagina.success) return { error: "take deve estar entre 1 e 100", status: 422 };
    return listarPontos({ ...pagina.data, usuario });
  });
}

export function POST(req: Request) {
  return responderConfiguracao(req, 201, async (usuario) => criarPonto(await req.json().catch(() => null), usuario));
}

export const OPTIONS = buildCorsResponse;
