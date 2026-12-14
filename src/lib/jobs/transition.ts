import "server-only";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { jobEvents, jobs } from "../db/schema";
import { STATUSES, SIDE_STATUSES, type StatusCode } from "../domain/statuses";
import { enqueueMessage } from "../messaging/outbox";

type Actor = { type: "staff" | "client" | "brand" | "system"; id?: string };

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
  /** Skip the status's default message (e.g. when merging M17 into M18). */
  silent?: boolean;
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

  if (!opts.silent) {
    const client = await d.query.clients.findFirst({ where: (c, { eq }) => eq(c.id, job.clientId) });
    if (client) {
      for (const code of def.messages) {
        await enqueueMessage({
          tenantId: job.tenantId,
          phone: client.phone,
          clientId: client.id,
          jobId: job.id,
          templateCode: code,
          language: client.language,
          vars: { name: client.name ?? "", job: job.number, ...opts.vars },
        });
      }
    }
  }
  return { from: job.status, to: opts.to };
}
