import "server-only";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { jobEvents, jobs } from "../db/schema";
import { STATUSES, SIDE_STATUSES, type StatusCode } from "../domain/statuses";
import { enqueueMessage } from "../messaging/outbox";
import { TEMPLATE_LINK, appUrl, paths } from "../links";
import { hoursLabel, loadJob, productLabel } from "./context";

export type Actor = { type: "staff" | "client" | "brand" | "system"; id?: string };

/**
 * The single way to change a job's status: updates the job, writes the timeline event,
 * and queues the WhatsApp message(s) mapped to the new status. Screens call this; they never
 * write status or messages directly, so "status drives messages" holds everywhere.
 */
export async function transitionJob(opts: {
  jobId: string;
  to: StatusCode;
  actor: Actor;
  note?: string;
  vars?: Record<string, string | number | undefined>;
  /** Skip the status's default message (e.g. internal steps of a desk quick fix). */
  silent?: boolean;
  /** Extra job fields to set in the same write. */
  set?: Partial<typeof jobs.$inferInsert>;
}) {
  const d = db();
  const job = await d.query.jobs.findFirst({ where: eq(jobs.id, opts.jobId) });
  if (!job) throw new Error("Job not found");

  const def = [...STATUSES, ...SIDE_STATUSES].find((s) => s.code === opts.to)!;
  const now = new Date();

  await d.batch([
    d
      .update(jobs)
      .set({
        ...opts.set,
        status: opts.to,
        updatedAt: now,
        ...(opts.to === "ready" ? { readyAt: now } : {}),
        ...(opts.to === "collected" ? { collectedAt: now } : {}),
      })
      .where(eq(jobs.id, job.id)),
    d.insert(jobEvents).values({
      jobId: job.id,
      type: "status",
      fromStatus: job.status,
      toStatus: opts.to,
      actorType: opts.actor.type,
      actorId: opts.actor.id,
      note: opts.note,
      clientVisible: "clientVisible" in def ? def.clientVisible : true,
    }),
  ]);

  if (!opts.silent) for (const code of def.messages) await sendJobMessage(job.id, code, opts.vars);
  return { from: job.status, to: opts.to };
}

/** Queues one template message about a job, filling the standard placeholders. */
export async function sendJobMessage(jobId: string, code: string, vars?: Record<string, string | number | undefined>, notBefore?: Date) {
  const ctx = await loadJob({ id: jobId });
  if (!ctx) return;
  const base = await appUrl();
  const linkKind = TEMPLATE_LINK[code] ?? "track";
  return enqueueMessage({
    tenantId: ctx.job.tenantId,
    phone: ctx.client.phone,
    clientId: ctx.client.id,
    jobId,
    templateCode: code,
    language: ctx.client.language,
    notBefore,
    vars: {
      name: ctx.client.name?.split(" ")[0] ?? "there",
      job: ctx.job.number,
      brand: ctx.brand?.name ?? "the brand",
      product: productLabel(ctx),
      branch: ctx.branch.name,
      hours: hoursLabel(ctx.branch.hours),
      link: `${base}${paths[linkKind](ctx.job.publicToken)}`,
      ...vars,
    },
  });
}

/** Adds a non-status entry (note, photo, escalation...) to the job timeline. */
export async function addJobEvent(e: typeof jobEvents.$inferInsert) {
  const d = db();
  await d.batch([d.insert(jobEvents).values(e), d.update(jobs).set({ updatedAt: new Date() }).where(eq(jobs.id, e.jobId))]);
}
