import { currentTenantId } from "@/lib/db";
import { tvState } from "@/lib/tv/state";

// Polled every 2 seconds by the TV queue screen (/tv).
export async function GET() {
  return Response.json(await tvState(currentTenantId()), { headers: { "cache-control": "no-store" } });
}
