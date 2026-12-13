import { createHash } from "node:crypto";
import { buildCorsResponse } from "@/lib/auth/middleware";
import { historico } from "@/modules/facial/facial.http";

export const OPTIONS = buildCorsResponse;

export async function GET(req: Request) {
  const inicial = await historico(req);
  if (!inicial.ok) return inicial;
  const headers = new Headers(inicial.headers);
  headers.set("Content-Type", "text/event-stream; charset=utf-8");
  headers.set("X-Accel-Buffering", "no");
  headers.set("Cache-Control", "private, no-store, no-transform");
  const encoder = new TextEncoder();
  let cursor = req.headers.get("last-event-id");
  let encerrar: () => void;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let ativo = true;
      const inicio = Date.now();
      let timer: ReturnType<typeof setTimeout>;
      encerrar = () => {
        ativo = false;
        clearTimeout(timer);
        req.signal.removeEventListener("abort", encerrar);
      };
      req.signal.addEventListener("abort", encerrar);
      async function publicar(primeira?: Response) {
        try {
          // Em desenvolvimento a conexão aberta conserva a versão anterior do módulo.
          // EventSource reconecta com Last-Event-ID após o fechamento.
          if (process.env.NODE_ENV === "development" && Date.now() - inicio >= 60000) {
            if (ativo) controller.close();
            encerrar();
            return;
          }
          // Revalidar sessão, permissões e limite inclusive em conexões persistentes.
          const pagina = primeira ?? await historico(req);
          if (!pagina.ok) { if (ativo) controller.close(); encerrar(); return; }
          const dados = await pagina.text();
          if (!ativo) return;
          // A versão da página muda também ao chegar evidência para um acesso já exibido.
          const versao = createHash("sha256").update(dados).digest("hex");
          if ((controller.desiredSize ?? 0) > 0) {
            const mensagem = versao === cursor ? ": ativo\n\n" : "id: " + versao + "\ndata: " + dados + "\n\n";
            controller.enqueue(encoder.encode(mensagem));
            cursor = versao;
          }
          timer = setTimeout(publicar, 5000);
        } catch {
          if (ativo) controller.close();
          encerrar();
        }
      }
      void publicar(inicial);
    },
    cancel() { encerrar(); },
  });
  return new Response(stream, { headers });
}
