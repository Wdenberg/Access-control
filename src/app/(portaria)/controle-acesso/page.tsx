import { ControleAcesso } from "@/components/portaria/ControleAcesso";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function ControleAcessoPage() {
  return <ControleAcesso fuso={config.TZ} />;
}
