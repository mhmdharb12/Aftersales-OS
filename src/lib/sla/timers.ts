import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { db, env } from "../db";
import { slaRules, slaTimers } from "../db/schema";

export type WaitingOn =
  | "token_called"
  | "inspection_start"
  | "supervisor_decision"
  | "brand_decision"
  | "brand_info_request"
  | "client_quote_approval"
  | "qa"
  | "collection"
  | "client_reply";

export const isDemo = () => String(env().DEMO_MODE) === "true";

/** Starts a timer from the tenant's SLA rule. In demo mode the rule's demo minutes apply, so reminders fire on stage. */
export async function startTimer(opts: {
  tenantId: string;
  waitingOn: WaitingOn;
  jobId?: string;
  bookingId?: string;
  claimId?: string;
}) {
  const d = db();
  const rule = await d.query.slaRules.findFirst({
    where: and(eq(slaRules.tenantId, opts.tenantId), eq(slaRules.waitingOn, opts.waitingOn)),
  });
  const minutes = (isDemo() ? rule?.demoMinutes : null) ?? rule?.durationMinutes ?? 60;
  const now = Date.now();
  const due = now + minutes * 60_000;
  const remind = now + Math.round(minutes * 60_000 * ((rule?.reminderPct ?? 75) / 100));
  await stopTimers({ waitingOn: opts.waitingOn, jobId: opts.jobId, bookingId: opts.bookingId });
  const [t] = await d
    .insert(slaTimers)
    .values({ ...opts, startedAt: new Date(now), remindAt: new Date(remind), dueAt: new Date(due) })
    .returning();
  return t;
}

/** Stops open timers for a job or booking, optionally only one waiting state. */
export async function stopTimers(opts: { jobId?: string; bookingId?: string; waitingOn?: WaitingOn }) {
  if (!opts.jobId && !opts.bookingId) return;
  const conds = [isNull(slaTimers.stoppedAt)];
  if (opts.jobId) conds.push(eq(slaTimers.jobId, opts.jobId));
  if (opts.bookingId) conds.push(eq(slaTimers.bookingId, opts.bookingId));
  if (opts.waitingOn) conds.push(eq(slaTimers.waitingOn, opts.waitingOn));
  await db().update(slaTimers).set({ stoppedAt: new Date() }).where(and(...conds));
}
