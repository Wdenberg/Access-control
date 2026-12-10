import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { autorizarDocumentacao } from "@/modules/identidade/openapi";
import Swagger from "./Swagger";

export default async function DocsPage() {
  const req = new Request("http://localhost/docs", { headers: await headers() });
  const erro = await autorizarDocumentacao(req);
  if (erro?.status === 404) notFound();
  if (erro) return <p>Documentação restrita à sessão administrativa.</p>;
  return <Swagger />;
}
