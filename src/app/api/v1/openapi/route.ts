import { servirContrato } from "@/modules/identidade/openapi";
export const runtime = "nodejs";

export function GET(req: Request) {
  return servirContrato(req, "yaml");
}
