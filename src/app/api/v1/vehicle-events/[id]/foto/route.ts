import { buildCorsResponse, requireAuth } from "@/lib/auth/middleware";
import { fotoVeicular } from "@/modules/veicular/veicular.service";

export const OPTIONS = buildCorsResponse;
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if (auth.response) return auth.response;
  const r = await fotoVeicular((await params).id, auth.user);
  if ("error" in r) return Response.json({ error: r.error }, { status: r.status });
  return new Response(new Uint8Array(r.foto), { headers: {
    "Cache-Control": "private, no-store", "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff",
  } });
}
