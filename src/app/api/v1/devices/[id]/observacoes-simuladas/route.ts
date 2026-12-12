import { buildCorsResponse } from "@/lib/auth/middleware";
import { responderConfiguracao } from "@/modules/dispositivos/dispositivo.http";
import { registrarObservacao } from "@/modules/veiculos/observacao.service";

export const runtime = "nodejs";

export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return responderConfiguracao(req, 201, async (usuario) =>
    registrarObservacao((await params).id, await req.json().catch(() => null), usuario));
}

export const OPTIONS = buildCorsResponse;
