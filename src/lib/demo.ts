import "server-only";
import { sql } from "drizzle-orm";
import { db } from "./db";

/** Clears the demo floor (jobs, clients, bookings, messages) and keeps catalogue, staff, templates and SLA rules. */
export async function resetDemo(tenantId: string) {
  const d = db();
  const jobScoped = ["feedback", "payments", "claims", "escalations", "job_events", "files"];
  const stmts = [
    // Rows that point at claims, jobs or bookings go first (SLA timers can point at a claim).
    sql`DELETE FROM sla_timers WHERE tenant_id = ${tenantId}`,
    sql`DELETE FROM notifications WHERE tenant_id = ${tenantId}`,
    ...jobScoped.map((t) => sql.raw(`DELETE FROM ${t} WHERE job_id IN (SELECT id FROM jobs WHERE tenant_id = '${tenantId.replace(/'/g, "")}')`)),
    sql`DELETE FROM quote_lines WHERE quote_id IN (SELECT q.id FROM quotes q JOIN jobs j ON j.id = q.job_id WHERE j.tenant_id = ${tenantId})`,
    sql`DELETE FROM quotes WHERE job_id IN (SELECT id FROM jobs WHERE tenant_id = ${tenantId})`,
    sql`UPDATE tags SET job_id = NULL, state = 'free', paired_at = NULL, paired_by = NULL WHERE tenant_id = ${tenantId}`,
    sql`DELETE FROM messages WHERE tenant_id = ${tenantId}`,
    sql`DELETE FROM jobs WHERE tenant_id = ${tenantId}`,
    sql`DELETE FROM devices WHERE tenant_id = ${tenantId}`,
    sql`DELETE FROM bookings WHERE tenant_id = ${tenantId}`,
    sql`DELETE FROM otps WHERE tenant_id = ${tenantId}`,
    sql`DELETE FROM counters WHERE tenant_id = ${tenantId} AND scope NOT LIKE 'JOB%'`,
    sql`DELETE FROM clients WHERE tenant_id = ${tenantId}`,
  ];
  for (const s of stmts) await d.run(s);
}
