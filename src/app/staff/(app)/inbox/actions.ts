"use server";
import { revalidatePath } from "next/cache";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/session";
import { ACTS } from "@/lib/domain/roles";
import { db } from "@/lib/db";
import { clients, messages } from "@/lib/db/schema";
import { enqueueMessage } from "@/lib/messaging/outbox";
import { addJobEvent } from "@/lib/jobs/transition";

// Replies come from the comms team; others can read the inbox (ACTS.inbox).
const ROLES = [...ACTS.inbox];

/**
 * Reply from the shared inbox (scene 10). The first reply from a team member starts with one short
 * introduction ("Hi Sara, this is Maria from Jashanmal Service."); later replies go as they are, until
 * someone else from the team replies, who then introduces themselves once.
 */
export async function reply(phone: string, jobId: string | null, text: string) {
  const s = await requireStaff(ROLES);
  if (!text.trim()) return { ok: false as const, error: "Write a message." };
  const c = await db().query.clients.findFirst({ where: and(eq(clients.tenantId, s.tenantId), eq(clients.phone, phone)) });
  const first = s.name.split(/[\s(]/)[0];
  const last = await db().query.messages.findFirst({
    where: and(eq(messages.tenantId, s.tenantId), eq(messages.phone, phone), eq(messages.direction, "out"), isNotNull(messages.sentBy)),
    orderBy: desc(messages.createdAt),
  });
  // created_at defaults to whole seconds, so stamp both: the bridge sends in created_at order.
  const now = Date.now();
  if (last?.sentBy !== s.userId) {
    const hi = c?.name ? `Hi ${c.name.split(/\s+/)[0]}, this` : "Hi, this";
    const intro = await enqueueMessage({ tenantId: s.tenantId, phone, clientId: c?.id, jobId: jobId ?? undefined, body: `${hi} is ${first} from Jashanmal Service. 👋` });
    await db().update(messages).set({ sentBy: s.userId, createdAt: new Date(now) }).where(eq(messages.id, intro.id));
  }
  const m = await enqueueMessage({ tenantId: s.tenantId, phone, clientId: c?.id, jobId: jobId ?? undefined, body: text.trim() });
  await db().update(messages).set({ sentBy: s.userId, createdAt: new Date(now + 1) }).where(eq(messages.id, m.id));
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
