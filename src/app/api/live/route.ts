import { sql } from "drizzle-orm";
import { currentTenantId, db } from "@/lib/db";

// Cheap change feed for live boards: clients poll this every few seconds and call
// router.refresh() when the version changes (see src/components/live/LiveRefresh.tsx).
// Can be swapped for a Durable Object + WebSocket later without touching screens.
export async function GET() {
  const t = currentTenantId();
  // Scalar subqueries combined with max(): D1 caps compound SELECTs (UNION), which made this 500.
  const [row] = await db().all<{ v: number | null }>(sql`
    select max(
      coalesce((select max(updated_at) from jobs where tenant_id = ${t}), 0),
      coalesce((select max(je.created_at) from job_events je join jobs j on j.id = je.job_id where j.tenant_id = ${t}), 0),
      coalesce((select max(max(created_at, coalesce(called_at, 0), coalesce(arrived_at, 0))) from bookings where tenant_id = ${t}), 0),
      coalesce((select max(created_at) from messages where tenant_id = ${t}), 0),
      coalesce((select max(created_at) from notifications where tenant_id = ${t}), 0)
    ) as v`);
  return Response.json({ v: row?.v ?? 0 }, { headers: { "cache-control": "no-store" } });
}
