import { buildCorsResponse } from "@/lib/auth/middleware";
import { reconciliar } from "@/modules/facial/facial.http";

export const OPTIONS = buildCorsResponse;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return reconciliar(req, (await params).id);
}
