import { callback } from "@/modules/facial/control-id";

// O sinal de vida mantém a mesma rota de desenvolvimento pronta para a leitura.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const tipo = req.headers.get("x-control-id-event");
  if (tipo !== "conexao" && tipo !== "sessao" && tipo !== "identificacao" && tipo !== "secbox")
    return new Response(null, { status: 400 });
  return callback(req, (await params).id, tipo);
}
