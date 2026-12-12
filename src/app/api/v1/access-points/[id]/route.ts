import { buildCorsResponse } from "@/lib/auth/middleware";
import { responderConfiguracao } from "@/modules/dispositivos/dispositivo.http";
import { atualizarPonto } from "@/modules/dispositivos/dispositivo.service";

export const runtime = "nodejs";

export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return responderConfiguracao(req, 200, async (usuario) =>
    atualizarPonto((await params).id, await req.json().catch(() => null), usuario));
}

export const OPTIONS = buildCorsResponse;
