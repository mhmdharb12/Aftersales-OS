import { sql } from "drizzle-orm";
import { currentTenantId, db } from "@/lib/db";

// Cheap change feed for live boards: clients poll this every few seconds and call
// router.refresh() when the version changes (see src/components/live/LiveRefresh.tsx).
// Can be swapped for a Durable Object + WebSocket later without touching screens.
export async function GET() {
  const t = currentTenantId();
  const [row] = await db().all<{ v: number | null }>(sql`
    select max(v) as v from (
      select max(updated_at) as v from jobs where tenant_id = ${t}
      union all select max(created_at) from job_events
      union all select max(created_at) from bookings where tenant_id = ${t}
      union all select max(coalesce(called_at, arrived_at, created_at)) from bookings where tenant_id = ${t}
      union all select max(created_at) from messages where tenant_id = ${t}
      union all select max(created_at) from notifications where tenant_id = ${t}
    )`);
  return Response.json({ v: row?.v ?? 0 }, { headers: { "cache-control": "no-store" } });
}
