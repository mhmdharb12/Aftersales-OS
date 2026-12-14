"use server";
import { and, eq } from "drizzle-orm";
import { currentTenantId, db } from "@/lib/db";
import { bookings, brands, productTypes } from "@/lib/db/schema";
import { issueOtp, normalisePhone, verifyOtp } from "@/lib/auth/otp";
import { getClient, startClientSession } from "@/lib/auth/session";
import { arriveOrWalkIn, createSlotBooking, mainBranch, slotsFor, upsertClient } from "@/lib/queue";
import { enqueueMessage } from "@/lib/messaging/outbox";
import { publicToken } from "@/lib/ids";
import { localDate } from "@/lib/time";

type R<T = object> = ({ ok: true } & T) | { ok: false; error: string; needCode?: boolean };

/** Step 1 of every client form: send a WhatsApp OTP unless this phone already has a verified session here. */
export async function sendCode(rawPhone: string, kiosk = false): Promise<R<{ phone: string; verified: boolean }>> {
  const phone = normalisePhone(rawPhone);
  if (!phone) return { ok: false, error: "Enter a valid mobile number, e.g. 050 123 4567" };
  const s = await getClient();
  if (!kiosk && s?.phone === phone) return { ok: true, phone, verified: true };
  const r = await issueOtp({ tenantId: currentTenantId(), phone, purpose: "login" });
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, phone, verified: false };
}

/** Verifies the OTP (if needed), creates or updates the client and, off the kiosk, keeps them signed in for 30 days. */
async function verified(phone: string, code: string | undefined, name: string, kiosk: boolean) {
  const tenantId = currentTenantId();
  const s = await getClient();
  const already = !kiosk && s?.phone === phone;
  if (!already) {
    if (!code || !(await verifyOtp({ tenantId, phone, purpose: "login", code }))) return null;
  }
  const client = await upsertClient(tenantId, phone, name.trim() || undefined);
  if (!kiosk) await startClientSession({ clientId: client.id, tenantId, phone });
  return client;
}

export async function getSlots(date: string) {
  const slots = await slotsFor(currentTenantId(), date);
  return slots.map((s) => ({ start: s.start.getTime(), label: s.label, free: s.free }));
}

export async function bookSlot(input: {
  phone: string; code?: string; name: string; slotStart: number; brandId?: string; productTypeId?: string; notes?: string;
}): Promise<R<{ token: string }>> {
  if (!input.name.trim()) return { ok: false, error: "Please enter your name." };
  const client = await verified(input.phone, input.code, input.name, false);
  if (!client) return { ok: false, error: "That code didn't work. Check WhatsApp and try again.", needCode: true };
  const slots = await slotsFor(currentTenantId(), localDate(new Date(input.slotStart)));
  const slot = slots.find((s) => s.start.getTime() === input.slotStart);
  if (!slot || slot.free <= 0) return { ok: false, error: "That time was just taken. Please pick another slot." };
  const b = await createSlotBooking({
    tenantId: currentTenantId(), clientId: client.id, phone: client.phone, name: client.name ?? input.name,
    slotStart: slot.start, brandId: input.brandId, productTypeId: input.productTypeId, notes: input.notes,
  });
  return { ok: true, token: b.publicToken };
}

export async function joinQueue(input: {
  phone: string; code?: string; name: string; brandId?: string; productTypeId?: string; notes?: string; kiosk?: boolean;
}): Promise<R<{ token: string }>> {
  if (!input.name.trim()) return { ok: false, error: "Please enter your name." };
  const client = await verified(input.phone, input.code, input.name, !!input.kiosk);
  if (!client) return { ok: false, error: "That code didn't work. Check WhatsApp and try again.", needCode: true };
  const b = await arriveOrWalkIn({
    tenantId: currentTenantId(), clientId: client.id, phone: client.phone, name: client.name ?? input.name,
    brandId: input.brandId, productTypeId: input.productTypeId, notes: input.notes,
  });
  return { ok: true, token: b.publicToken };
}

export async function requestHomeVisit(input: {
  phone: string; code?: string; name: string; brandId: string; productTypeId?: string; address: string; preferredDate?: string; underWarranty?: boolean; notes?: string;
}): Promise<R> {
  if (!input.name.trim() || !input.address.trim()) return { ok: false, error: "Please enter your name and address." };
  const client = await verified(input.phone, input.code, input.name, false);
  if (!client) return { ok: false, error: "That code didn't work. Check WhatsApp and try again.", needCode: true };
  const tenantId = currentTenantId();
  const br = await mainBranch(tenantId);
  const d = db();
  await d.insert(bookings).values({
    tenantId, branchId: br.id, clientId: client.id, kind: "home_visit", serviceDate: input.preferredDate || localDate(),
    publicToken: publicToken(), brandId: input.brandId, productTypeId: input.productTypeId || null, notes: input.notes || null,
    homeVisit: { address: input.address, preferredDate: input.preferredDate, underWarranty: input.underWarranty },
  });
  const brand = await d.query.brands.findFirst({ where: and(eq(brands.id, input.brandId), eq(brands.tenantId, tenantId)) });
  const pt = input.productTypeId ? await d.query.productTypes.findFirst({ where: eq(productTypes.id, input.productTypeId) }) : null;
  await enqueueMessage({
    tenantId, phone: client.phone, clientId: client.id,
    body: `Thanks ${client.name?.split(" ")[0] ?? ""}, we've received your home visit request for your ${brand?.name ?? ""} ${pt?.name?.toLowerCase() ?? "appliance"}. Our team will call you to confirm a time.`,
  });
  return { ok: true };
}
