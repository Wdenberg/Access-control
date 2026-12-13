import { callback } from "@/modules/facial/control-id";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return callback(req, (await params).id, "identificacao");
}
