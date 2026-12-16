"use server";
import { revalidatePath } from "next/cache";
import { and, eq, isNull, or } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { messages, notifications } from "@/lib/db/schema";
import { resetDemo } from "@/lib/demo";

export async function resetDemoData(confirm: string) {
  const s = await requireStaff(["store_manager", "admin"]);
  if (confirm.trim().toUpperCase() !== "RESET") return { ok: false as const, error: "Type RESET to confirm." };
  await resetDemo(s.tenantId);
  revalidatePath("/", "layout");
  return { ok: true as const };
}

/** Puts a failed WhatsApp message back in the queue (the bridge sends it on its next pass). */
export async function retryMessage(id: string) {
  const s = await requireStaff(["store_manager", "admin"]);
  await db().update(messages).set({ state: "queued", error: null, notBefore: null }).where(and(eq(messages.id, id), eq(messages.tenantId, s.tenantId), eq(messages.state, "failed")));
  revalidatePath("/staff/manager");
  return { ok: true as const };
}

export async function markAllRead() {
  const s = await requireStaff();
  await db().update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.tenantId, s.tenantId), isNull(notifications.readAt), or(eq(notifications.userId, s.userId), eq(notifications.role, s.role))));
  revalidatePath("/staff", "layout");
  return { ok: true as const };
}
