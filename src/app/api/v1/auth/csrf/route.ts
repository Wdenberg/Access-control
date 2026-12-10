import { buildCorsResponse, csrfResponse } from "@/lib/auth/middleware";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = csrfResponse;
export const OPTIONS = buildCorsResponse;
