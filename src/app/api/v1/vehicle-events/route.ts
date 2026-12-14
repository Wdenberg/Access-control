import { buildCorsResponse } from "@/lib/auth/middleware";
import { historicoVeicular } from "@/modules/veiculos/fluxo.http";

export const OPTIONS = buildCorsResponse;
export const GET = historicoVeicular;
