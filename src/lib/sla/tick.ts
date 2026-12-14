import "server-only";
import { and, eq, isNull, lte } from "drizzle-orm";
import { db } from "../db";
import { notifications, slaRules, slaTimers } from "../db/schema";
import { sendJobMessage } from "../jobs/transition";

/** Waiting states owned by the client: the reminder is a WhatsApp message, not an in-app note. */
const CLIENT_REMINDER: Record<string, string> = { client_quote_approval: "M10", collection: "M19" };

/**
 * Runs every minute from the Worker cron. Fires the 75% reminder and the 100% escalation
 * for every open SLA timer. Delayed WhatsApp messages need nothing here: the outbox only
 * hands out messages whose not_before has passed.
 */
export async function slaTick(now = new Date()) {
  const d = db();
  const due = await d.query.slaTimers.findMany({
    where: and(isNull(slaTimers.stoppedAt), lte(slaTimers.remindAt, now)),
    limit: 200,
  });
  let reminded = 0;
  let escalated = 0;

  for (const t of due) {
    const rule = await d.query.slaRules.findFirst({
      where: and(eq(slaRules.tenantId, t.tenantId), eq(slaRules.waitingOn, t.waitingOn)),
    });
    if (!t.remindedAt) {
      const code = CLIENT_REMINDER[t.waitingOn];
      if (code && t.jobId) await sendJobMessage(t.jobId, code);
      await d.insert(notifications).values({
        tenantId: t.tenantId,
        role: rule?.ownerRole,
        jobId: t.jobId,
        kind: "sla_reminder",
        title: `Reminder: ${t.waitingOn.replace(/_/g, " ")} is due soon`,
      });
      await d.update(slaTimers).set({ remindedAt: now }).where(eq(slaTimers.id, t.id));
      reminded++;
    }
    if (!t.escalatedAt && t.dueAt <= now) {
      await d.insert(notifications).values({
        tenantId: t.tenantId,
        role: rule?.escalateToRole ?? "store_manager",
        jobId: t.jobId,
        kind: "sla_escalation",
        title: `Overdue: ${t.waitingOn.replace(/_/g, " ")}`,
      });
      await d.update(slaTimers).set({ escalatedAt: now }).where(eq(slaTimers.id, t.id));
      escalated++;
    }
  }
  return { checked: due.length, reminded, escalated };
}
