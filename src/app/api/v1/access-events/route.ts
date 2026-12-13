import { buildCorsResponse } from "@/lib/auth/middleware";
import { historico } from "@/modules/facial/facial.http";

export const OPTIONS = buildCorsResponse;

export function GET(req: Request) {
  return historico(req);
}
