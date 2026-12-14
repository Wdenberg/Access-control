import { ControleVeicular } from "@/components/portaria/ControleVeicular";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function ControleVeicularPage() {
  return <ControleVeicular fuso={config.TZ} />;
}
