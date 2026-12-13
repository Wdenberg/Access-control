import { requireAuth } from "@/lib/auth/middleware";
import { prisma } from "@/lib/prisma";
import { podeVerFoto } from "@/modules/facial/facial.http";
import { lerFoto } from "@/modules/pessoas/foto";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if (auth.response) return auth.response;
  if (!podeVerFoto(auth.user)) return new Response(null, { status: 403 });
  const pessoa = await prisma.pessoa.findFirst({
    where: { id: (await ctx.params).id, tipo: "MORADOR" }, select: { fotoUrl: true },
  });
  const bytes = await lerFoto(pessoa?.fotoUrl ?? null);
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), { headers: {
    "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}
