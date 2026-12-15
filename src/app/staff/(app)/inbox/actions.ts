"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/session";
import { ACTS } from "@/lib/domain/roles";
import { db } from "@/lib/db";
import { clients, messages } from "@/lib/db/schema";
import { enqueueMessage } from "@/lib/messaging/outbox";
import { addJobEvent } from "@/lib/jobs/transition";

// Replies come from the comms team; others can read the inbox (ACTS.inbox).
const ROLES = [...ACTS.inbox];

/** Reply from the shared inbox, signed with the sender's first name (scene 10). */
export async function reply(phone: string, jobId: string | null, text: string) {
  const s = await requireStaff(ROLES);
  if (!text.trim()) return { ok: false as const, error: "Write a message." };
  const c = await db().query.clients.findFirst({ where: and(eq(clients.tenantId, s.tenantId), eq(clients.phone, phone)) });
  const first = s.name.split(/[\s(]/)[0];
  const m = await enqueueMessage({ tenantId: s.tenantId, phone, clientId: c?.id, jobId: jobId ?? undefined, body: `${text.trim()}\n– ${first}, Jashanmal Service` });
  await db().update(messages).set({ sentBy: s.userId }).where(eq(messages.id, m.id));
  revalidatePath("/staff/inbox");
  return { ok: true as const };
}

/** Internal note on the job: staff see it, the client doesn't. */
export async function note(jobId: string, text: string) {
  const s = await requireStaff(ROLES);
  if (!text.trim()) return { ok: false as const, error: "Write a note." };
  await addJobEvent({ jobId, type: "note", actorType: "staff", actorId: s.userId, note: `Inbox note: ${text.trim()}` });
  revalidatePath("/staff/inbox");
  return { ok: true as const };
}
