import { buildCorsResponse } from "@/lib/auth/middleware";
import { revogar } from "@/modules/facial/facial.http";

export const OPTIONS = buildCorsResponse;

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return revogar(req, (await params).id);
}
