import { streamEventos } from "@/lib/stream-eventos";
import { buildCorsResponse } from "@/lib/auth/middleware";
import { historicoVeicular } from "@/modules/veiculos/fluxo.http";

export const OPTIONS = buildCorsResponse;
export function GET(req: Request) {
  return streamEventos(req, historicoVeicular);
}
