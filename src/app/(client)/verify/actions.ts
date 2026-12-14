"use server";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { currentTenantId, db } from "@/lib/db";
import { clients } from "@/lib/db/schema";
import { issueOtp, normalisePhone, verifyOtp } from "@/lib/auth/otp";
import { startClientSession } from "@/lib/auth/session";

type State = { step: "phone" | "code"; phone?: string; error?: string };

/** Only allow same-site relative redirects after login. */
const safeNext = (n: unknown) => (typeof n === "string" && n.startsWith("/") && !n.startsWith("//") ? n : "/");

export async function requestCode(_: State, form: FormData): Promise<State> {
  const phone = normalisePhone(String(form.get("phone") ?? ""));
  if (!phone) return { step: "phone", error: "Enter a valid mobile number, e.g. 050 123 4567" };
  const r = await issueOtp({ tenantId: currentTenantId(), phone, purpose: "login" });
  if (!r.ok) return { step: "code", phone, error: r.error };
  return { step: "code", phone };
}

export async function confirmCode(prev: State, form: FormData): Promise<State> {
  const phone = prev.phone!;
  const tenantId = currentTenantId();
  const ok = await verifyOtp({ tenantId, phone, purpose: "login", code: String(form.get("code") ?? "") });
  if (!ok) return { ...prev, error: "That code didn't work. Check WhatsApp and try again." };

  const d = db();
  let client = await d.query.clients.findFirst({ where: and(eq(clients.tenantId, tenantId), eq(clients.phone, phone)) });
  if (!client) [client] = await d.insert(clients).values({ tenantId, phone, phoneVerifiedAt: new Date() }).returning();
  else await d.update(clients).set({ phoneVerifiedAt: new Date() }).where(eq(clients.id, client.id));

  await startClientSession({ clientId: client.id, tenantId, phone });
  redirect(safeNext(form.get("next")));
}
