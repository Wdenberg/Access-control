import { buildCorsResponse } from "@/lib/auth/middleware";
import { simular } from "@/modules/facial/facial.http";

export const OPTIONS = buildCorsResponse;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return simular(req, (await params).id);
}
