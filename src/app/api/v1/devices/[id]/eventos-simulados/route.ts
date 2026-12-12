import { buildCorsResponse } from "@/lib/auth/middleware";
import { responderConfiguracao } from "@/modules/dispositivos/dispositivo.http";
import { registrarEventoSimulado } from "@/modules/dispositivos/dispositivo.service";

export const runtime = "nodejs";

export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return responderConfiguracao(req, 201, async (usuario) =>
    registrarEventoSimulado((await params).id, await req.json().catch(() => null), usuario));
}

export const OPTIONS = buildCorsResponse;
