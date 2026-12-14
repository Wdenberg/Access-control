import { z } from "zod";
import { buildCorsResponse } from "@/lib/auth/middleware";
import { responderConfiguracao } from "@/modules/dispositivos/dispositivo.http";
import { revogarTag } from "@/modules/veiculos/veiculo.service";

export const OPTIONS = buildCorsResponse;

export function POST(req: Request, { params }: { params: Promise<{ id: string; tagId: string }> }) {
  return responderConfiguracao(req, 200, async usuario => {
    const { id, tagId } = await params;
    if (!z.object({}).strict().safeParse(await req.json().catch(() => null)).success) {
      return { error: "Envie um objeto vazio.", status: 422 };
    }
    return revogarTag(id, tagId, usuario);
  });
}
