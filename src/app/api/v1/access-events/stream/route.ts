import { buildCorsResponse } from "@/lib/auth/middleware";
import { streamEventos } from "@/lib/stream-eventos";
import { historico } from "@/modules/facial/facial.http";

export const OPTIONS = buildCorsResponse;
export function GET(req: Request) {
  return streamEventos(req, historico);
}
