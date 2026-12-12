import { buildCorsResponse } from "@/lib/auth/middleware";
import { responderConfiguracao } from "@/modules/dispositivos/dispositivo.http";
import { testarConexaoDispositivo } from "@/modules/dispositivos/dispositivo.service";

export const runtime = "nodejs";

export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return responderConfiguracao(req, 200, async (usuario) => {
    const texto = await req.text();
    let opcoes: unknown = {};
    if (texto.length) {
      try {
        opcoes = JSON.parse(texto);
      } catch {
        opcoes = null;
      }
    }
    return testarConexaoDispositivo((await params).id, usuario, opcoes);
  });
}

export const OPTIONS = buildCorsResponse;
