import { buildCorsResponse } from "@/lib/auth/middleware";
import { simularVeicular } from "@/modules/veiculos/fluxo.http";

export const OPTIONS = buildCorsResponse;
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return simularVeicular(req, (await params).id);
}
