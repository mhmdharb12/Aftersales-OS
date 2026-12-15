"use server";
import { revalidatePath } from "next/cache";
import { and, eq, isNull, or } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { notifications } from "@/lib/db/schema";

const mine = (s: { tenantId: string; userId: string; role: string }) =>
  and(eq(notifications.tenantId, s.tenantId), isNull(notifications.readAt), or(eq(notifications.userId, s.userId), eq(notifications.role, s.role)));

/** Marks one alert as read (when it is opened from the bell). */
export async function markAlertRead(id: string) {
  const s = await requireStaff();
  await db().update(notifications).set({ readAt: new Date() }).where(and(mine(s), eq(notifications.id, id)));
  revalidatePath("/staff", "layout");
}

/** Clears the bell. */
export async function markAlertsRead() {
  const s = await requireStaff();
  await db().update(notifications).set({ readAt: new Date() }).where(mine(s));
  revalidatePath("/staff", "layout");
}
