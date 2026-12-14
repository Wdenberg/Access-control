import { Eventos } from "@/components/portaria/Eventos";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function EventosPage() {
  return <Eventos fuso={config.TZ} />;
}
