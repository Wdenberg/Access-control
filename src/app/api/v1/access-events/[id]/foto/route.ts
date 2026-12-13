import { open } from "node:fs/promises";
import { join } from "node:path";
import { buildCorsResponse, requireAuth } from "@/lib/auth/middleware";
import { prisma } from "@/lib/prisma";
import { config } from "@/lib/config";
import { arquivoFoto, podeVerFoto } from "@/modules/facial/facial.http";

export const OPTIONS = buildCorsResponse;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if (auth.response) return auth.response;
  if (!podeVerFoto(auth.user)) return Response.json({ error: "Permissão insuficiente" }, { status: 403 });
  const a = await prisma.acesso.findFirst({
    where: { id: (await params).id, tipo: { in: ["FACIAL", "MANUAL"] } },
    select: { fotoUrl: true, pessoa: { select: { fotoUrl: true } } },
  });
  const nome = arquivoFoto(a?.fotoUrl ?? a?.pessoa?.fotoUrl ?? null);
  const ausente = () => Response.json({ error: "Foto indisponível" }, { status: 404 });
  if (!nome) return ausente();
  try {
    const arquivo = await open(join(config.MEDIA_DIR, nome), "r");
    try {
      const info = await arquivo.stat();
      if (!info.isFile() || info.size > config.MAX_UPLOAD_SIZE) return ausente();
      const bytes = await arquivo.readFile();
      if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) return ausente();
      return new Response(new Uint8Array(bytes), { headers: {
        "Cache-Control": "private, no-store", "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff",
      } });
    } finally { await arquivo.close(); }
  } catch { return ausente(); }
}
