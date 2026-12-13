import { buildCorsResponse } from "@/lib/auth/middleware";
import { listar, cadastrar } from "@/modules/facial/facial.http";

export const OPTIONS = buildCorsResponse;

export function GET(req: Request) {
  return listar(req);
}

export function POST(req: Request) {
  return cadastrar(req);
}
