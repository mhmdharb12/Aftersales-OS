"use server";
import { and, eq, inArray } from "drizzle-orm";
import { currentTenantId, db } from "@/lib/db";
import { bookings, brands, devices, productTypes } from "@/lib/db/schema";
import { issueOtp, normalisePhone, verifyOtp } from "@/lib/auth/otp";
import { getClient, startClientSession } from "@/lib/auth/session";
import { arriveOrWalkIn, createSlotBooking, mainBranch, slotsFor, upsertClient } from "@/lib/queue";
import { enqueueMessage } from "@/lib/messaging/outbox";
import { publicToken } from "@/lib/ids";
import { fmtTime, localDate } from "@/lib/time";
import { issueTicket, checkTicket } from "@/lib/auth/ticket";
import { ownedItems } from "@/lib/purchases";

type R<T = object> = ({ ok: true } & T) | { ok: false; error: string; needCode?: boolean };

export type IntakeItem = { id: string; brandId: string; productTypeId: string | null; label: string; serial: string | null; until: string | null; inWarranty: boolean | null; registered: boolean };
export type IntakeProfile = { phone: string; ticket: string; name: string; items: IntakeItem[]; today: { kind: string; label: string } | null };

/** What the client sees once their number is verified: their name, their items with warranty, and any visit booked today. */
async function profile(phone: string, kiosk: boolean): Promise<IntakeProfile> {
  const tenantId = currentTenantId();
  const client = await upsertClient(tenantId, phone);
  if (!kiosk) await startClientSession({ clientId: client.id, tenantId, phone });
  const items = (await ownedItems(tenantId, client.id)).map((i) => ({
    id: i.id, brandId: i.brandId, productTypeId: i.productTypeId, label: `${i.brandName} ${i.model || i.productName || ""}`.trim(),
    serial: i.serial, until: i.until, inWarranty: i.inWarranty, registered: i.registered,
  }));
  const b = await db().query.bookings.findFirst({
    where: and(eq(bookings.clientId, client.id), eq(bookings.serviceDate, localDate()), inArray(bookings.state, ["booked", "arrived", "called"]), inArray(bookings.kind, ["time_slot", "walk_in"])),
  });
  const today = b ? { kind: b.kind, label: b.kind === "time_slot" && b.slotStart ? `${b.token} at ${fmtTime(b.slotStart)}` : b.token ?? "" } : null;
  return { phone, ticket: await issueTicket(tenantId, phone), name: client.name ?? "", items, today };
}

/** Step 1 of every client form: the phone number. Sends a WhatsApp code unless this phone already has a session here. */
export async function sendCode(rawPhone: string, kiosk = false): Promise<R<{ phone: string; verified: false } | { phone: string; verified: true; profile: IntakeProfile }>> {
  const phone = normalisePhone(rawPhone);
  if (!phone) return { ok: false, error: "Enter a valid mobile number, e.g. 050 123 4567" };
  const s = await getClient();
  if (!kiosk && s?.phone === phone) return { ok: true, phone, verified: true, profile: await profile(phone, kiosk) };
  const r = await issueOtp({ tenantId: currentTenantId(), phone, purpose: "login" });
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, phone, verified: false };
}

/** Checks the WhatsApp code and, off the kiosk, keeps the client signed in for 30 days. */
export async function confirmCode(phone: string, code: string, kiosk = false): Promise<R<{ profile: IntakeProfile }>> {
  if (!(await verifyOtp({ tenantId: currentTenantId(), phone, purpose: "login", code }))) return { ok: false, error: "That code didn't work. Check WhatsApp and try again." };
  return { ok: true, profile: await profile(phone, kiosk) };
}

/** The booking steps carry the ticket from confirmCode instead of a second code. */
async function verified(phone: string, ticket: string | undefined, name: string) {
  const tenantId = currentTenantId();
  if (!(await checkTicket(tenantId, phone, ticket))) return null;
  return upsertClient(tenantId, phone, name.trim() || undefined);
}

/** A picked item must be the client's own; its brand and product then fill the booking. */
async function pickItem(clientId: string, input: { deviceId?: string; brandId?: string; productTypeId?: string }) {
  if (!input.deviceId) return { brandId: input.brandId, productTypeId: input.productTypeId, deviceId: undefined };
  const dv = await db().query.devices.findFirst({ where: and(eq(devices.id, input.deviceId), eq(devices.clientId, clientId)) });
  if (!dv) return { brandId: input.brandId, productTypeId: input.productTypeId, deviceId: undefined };
  return { brandId: dv.brandId, productTypeId: dv.productTypeId ?? undefined, deviceId: dv.id };
}

const EXPIRED = { ok: false as const, error: "Your code has expired. Please start again.", needCode: true };

export async function getSlots(date: string) {
  const slots = await slotsFor(currentTenantId(), date);
  return slots.map((s) => ({ start: s.start.getTime(), label: s.label, free: s.free }));
}

export async function bookSlot(input: {
  phone: string; ticket?: string; name: string; slotStart: number; deviceId?: string; brandId?: string; productTypeId?: string; notes?: string;
}): Promise<R<{ token: string }>> {
  if (!input.name.trim()) return { ok: false, error: "Please enter your name." };
  const client = await verified(input.phone, input.ticket, input.name);
  if (!client) return EXPIRED;
  const item = await pickItem(client.id, input);
  const slots = await slotsFor(currentTenantId(), localDate(new Date(input.slotStart)));
  const slot = slots.find((s) => s.start.getTime() === input.slotStart);
  if (!slot || slot.free <= 0) return { ok: false, error: "That time was just taken. Please pick another slot." };
  const b = await createSlotBooking({
    tenantId: currentTenantId(), clientId: client.id, phone: client.phone, name: client.name ?? input.name,
    slotStart: slot.start, ...item, notes: input.notes,
  });
  return { ok: true, token: b.publicToken };
}

export async function joinQueue(input: {
  phone: string; ticket?: string; name: string; deviceId?: string; brandId?: string; productTypeId?: string; notes?: string; kiosk?: boolean;
}): Promise<R<{ token: string }>> {
  if (!input.name.trim()) return { ok: false, error: "Please enter your name." };
  const client = await verified(input.phone, input.ticket, input.name);
  if (!client) return EXPIRED;
  const b = await arriveOrWalkIn({
    tenantId: currentTenantId(), clientId: client.id, phone: client.phone, name: client.name ?? input.name,
    ...(await pickItem(client.id, input)), notes: input.notes,
  });
  return { ok: true, token: b.publicToken };
}

export async function requestHomeVisit(input: {
  phone: string; ticket?: string; name: string; deviceId?: string; brandId?: string; productTypeId?: string; address: string; preferredDate?: string; underWarranty?: boolean; notes?: string;
}): Promise<R> {
  if (!input.name.trim() || !input.address.trim()) return { ok: false, error: "Please enter your name and address." };
  const client = await verified(input.phone, input.ticket, input.name);
  if (!client) return EXPIRED;
  const item = await pickItem(client.id, input);
  if (!item.brandId) return { ok: false, error: "Please choose the brand." };
  const tenantId = currentTenantId();
  const br = await mainBranch(tenantId);
  const d = db();
  await d.insert(bookings).values({
    tenantId, branchId: br.id, clientId: client.id, kind: "home_visit", serviceDate: input.preferredDate || localDate(),
    publicToken: publicToken(), brandId: item.brandId, productTypeId: item.productTypeId || null, deviceId: item.deviceId ?? null, notes: input.notes || null,
    homeVisit: { address: input.address, preferredDate: input.preferredDate, underWarranty: input.underWarranty },
  });
  const brand = await d.query.brands.findFirst({ where: and(eq(brands.id, item.brandId), eq(brands.tenantId, tenantId)) });
  const pt = item.productTypeId ? await d.query.productTypes.findFirst({ where: eq(productTypes.id, item.productTypeId) }) : null;
  await enqueueMessage({
    tenantId, phone: client.phone, clientId: client.id,
    body: `Thanks ${client.name?.split(" ")[0] ?? ""}, we've received your home visit request for your ${brand?.name ?? ""} ${pt?.name?.toLowerCase() ?? "appliance"}. Our team will call you to confirm a time.`,
  });
  return { ok: true };
}

export type KioskCheckIn =
  | { ok: true; token: string; name: string; already: boolean }
  | { ok: false; error: string; token?: string };

/** Check-in opens this many minutes before the slot; late is fine all day. */
const EARLY_MIN = 10;

/**
 * Kiosk "I have an appointment": the client shows the QR code from their WhatsApp card (it holds
 * the /q/<publicToken> link) to the tablet's camera, and today's booking joins the queue. Same
 * effect as replying HERE: the booking is marked arrived and the token card is sent again.
 */
export async function kioskCheckIn(scanned: string): Promise<KioskCheckIn> {
  const pub = /\/q\/([A-Za-z0-9_-]{8,})/.exec(scanned)?.[1] ?? (/^[A-Za-z0-9_-]{12,}$/.test(scanned.trim()) ? scanned.trim() : null);
  if (!pub) return { ok: false, error: "That isn't a Jashanmal token code. Show the QR code from your WhatsApp message." };
  const tenantId = currentTenantId();
  const d = db();
  const b = await d.query.bookings.findFirst({ where: and(eq(bookings.tenantId, tenantId), eq(bookings.publicToken, pub)) });
  if (!b || b.kind === "home_visit") return { ok: false, error: "We couldn't find this booking. Please ask at the service desk." };
  const token = b.token ?? "";
  if (["arrived", "called", "serving"].includes(b.state)) {
    const c0 = b.clientId ? await d.query.clients.findFirst({ where: (x, { eq }) => eq(x.id, b.clientId!) }) : null;
    return { ok: true, token, name: (c0?.name ?? "").split(" ")[0], already: true };
  }
  if (b.state !== "booked") return { ok: false, token, error: "This token was already used. Please ask at the service desk." };
  if (b.serviceDate !== localDate()) {
    return { ok: false, token, error: b.serviceDate < localDate() ? "This appointment was on an earlier day. Please ask at the service desk." : `Your appointment is on ${b.serviceDate}. See you then!` };
  }
  if (b.slotStart && Date.now() < b.slotStart.getTime() - EARLY_MIN * 60_000) {
    const opens = new Date(b.slotStart.getTime() - EARLY_MIN * 60_000);
    return { ok: false, token, error: `Your appointment is at ${fmtTime(b.slotStart)}. Check in from ${fmtTime(opens)}, or take a walk-in token if you'd rather not wait.` };
  }
  const c = b.clientId ? await d.query.clients.findFirst({ where: (x, { eq }) => eq(x.id, b.clientId!) }) : null;
  if (!c) return { ok: false, token, error: "We couldn't find this booking. Please ask at the service desk." };
  await arriveOrWalkIn({ tenantId, clientId: c.id, phone: c.phone, name: c.name ?? "" });
  return { ok: true, token, name: (c.name ?? "").split(" ")[0], already: false };
}
