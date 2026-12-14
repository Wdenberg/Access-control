import { callbackVeicular } from "@/modules/veiculos/fluxo.http";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return callbackVeicular(req, (await params).id);
}
