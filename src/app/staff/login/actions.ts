"use server";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { currentTenantId, db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { verifyPin } from "@/lib/auth/crypto";
import { startStaffSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/domain/roles";

export async function staffLogin(_: unknown, form: FormData): Promise<{ error?: string }> {
  const userId = String(form.get("userId") ?? "");
  const pin = String(form.get("pin") ?? "");
  const tenantId = currentTenantId();
  const user = await db().query.users.findFirst({
    where: and(eq(users.id, userId), eq(users.tenantId, tenantId), eq(users.active, true)),
  });
  if (!user || !(await verifyPin(pin, user.pinHash))) return { error: "Wrong PIN" };
  await startStaffSession({
    userId: user.id,
    tenantId,
    role: user.role,
    name: user.name,
    branchId: user.branchId,
    brandId: user.brandId,
  });
  redirect(roleHome(user.role));
}
