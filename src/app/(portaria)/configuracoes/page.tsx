import { Configuracoes } from "@/components/configuracoes/Configuracoes";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function ConfiguracoesPage() {
  return <Configuracoes fuso={config.TZ} />;
}
