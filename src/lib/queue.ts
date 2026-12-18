import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { bookings, branches, clients } from "./db/schema";
import { nextQueueToken, publicToken } from "./ids";
import { addDays, atLocal, fmtDay, fmtTime, localDate } from "./time";
import { enqueueMessage } from "./messaging/outbox";
import { appUrl, paths } from "./links";
import { startTimer, stopTimers } from "./sla/timers";

/** Average desk time per client, for the estimated wait shown on tokens and the display. */
export const MINUTES_PER_CLIENT = 8;

export async function mainBranch(tenantId: string) {
  return (await db().query.branches.findFirst({ where: eq(branches.tenantId, tenantId) }))!;
}

/** Finds the client by phone or creates them; updates the name if given. */
export async function upsertClient(tenantId: string, phone: string, name?: string, email?: string) {
  const d = db();
  let c = await d.query.clients.findFirst({ where: and(eq(clients.tenantId, tenantId), eq(clients.phone, phone)) });
  if (!c) [c] = await d.insert(clients).values({ tenantId, phone, name: name || null, email: email || null, phoneVerifiedAt: new Date() }).returning();
  else if ((name && name !== c.name) || (email && email !== c.email))
    [c] = await d.update(clients).set({ ...(name ? { name } : {}), ...(email ? { email } : {}) }).where(eq(clients.id, c.id)).returning();
  return c;
}

export type Slot = { start: Date; end: Date; label: string; free: number };

/** Bookable slots for a branch-local date, from the branch hours and slot rules. */
export async function slotsFor(tenantId: string, date: string): Promise<Slot[]> {
  const br = await mainBranch(tenantId);
  const rules = br.slotRules ?? { slotMinutes: 20, perSlot: 2, checkInWindowMinutes: 15 };
  const day = new Intl.DateTimeFormat("en-US", { timeZone: br.timezone, weekday: "short" }).format(atLocal(date, "12:00")).toLowerCase();
  const hours = br.hours?.[day];
  if (!hours) return [];
  const taken = await db().query.bookings.findMany({
    where: and(eq(bookings.branchId, br.id), eq(bookings.serviceDate, date), eq(bookings.kind, "time_slot"), inArray(bookings.state, ["booked", "arrived", "called", "serving", "done"])),
  });
  const out: Slot[] = [];
  const now = Date.now();
  for (let t = atLocal(date, hours[0]).getTime(); t < atLocal(date, hours[1]).getTime(); t += rules.slotMinutes * 60_000) {
    if (t < now + 10 * 60_000) continue;
    const used = taken.filter((b) => b.slotStart?.getTime() === t).length;
    out.push({ start: new Date(t), end: new Date(t + rules.slotMinutes * 60_000), label: fmtTime(t), free: rules.perSlot - used });
  }
  return out;
}

export function bookableDates(days = 6) {
  const today = localDate();
  return Array.from({ length: days }, (_, i) => addDays(today, i));
}

/** Pre-booking (scene 1): creates a TS booking, sends M01 with the QR link and schedules M02 reminders. */
export async function createSlotBooking(opts: {
  tenantId: string;
  clientId: string;
  phone: string;
  name: string;
  slotStart: Date;
  brandId?: string;
  productTypeId?: string;
  deviceId?: string;
  notes?: string;
}) {
  const d = db();
  const br = await mainBranch(opts.tenantId);
  const date = localDate(opts.slotStart);
  const slotMinutes = br.slotRules?.slotMinutes ?? 20;
  const token = await nextQueueToken(d, opts.tenantId, br.code, "TS", date);
  const [b] = await d
    .insert(bookings)
    .values({
      tenantId: opts.tenantId,
      branchId: br.id,
      clientId: opts.clientId,
      kind: "time_slot",
      token,
      serviceDate: date,
      slotStart: opts.slotStart,
      slotEnd: new Date(opts.slotStart.getTime() + slotMinutes * 60_000),
      publicToken: publicToken(),
      brandId: opts.brandId || null,
      productTypeId: opts.productTypeId || null,
      deviceId: opts.deviceId || null,
      notes: opts.notes || null,
    })
    .returning();
  const base = await appUrl();
  const link = `${base}${paths.queue(b.publicToken)}`;
  const map = br.mapUrl ?? `https://maps.google.com/?q=${encodeURIComponent(`Jashanmal Service Center ${br.name}`)}`;
  await enqueueMessage({
    tenantId: opts.tenantId, phone: opts.phone, clientId: opts.clientId, templateCode: "M01", mediaKey: `card:${b.publicToken}`,
    vars: { name: opts.name.split(" ")[0], date: fmtDay(opts.slotStart), time: fmtTime(opts.slotStart), branch: br.name, token, link, map, calendar: `${base}/api/ics/${b.publicToken}` },
  });
  for (const [ms, when] of [[24 * 3600_000, "tomorrow"], [3600_000, "in 1 hour"]] as const) {
    const at = new Date(opts.slotStart.getTime() - ms);
    if (at.getTime() > Date.now())
      await enqueueMessage({
        // The 1-hour reminder carries the QR card again, so it's at the top of the chat on arrival.
        tenantId: opts.tenantId, phone: opts.phone, clientId: opts.clientId, templateCode: "M02", notBefore: at,
        mediaKey: when === "in 1 hour" ? `card:${b.publicToken}` : undefined,
        vars: { when, time: fmtTime(opts.slotStart), token, map },
      });
  }
  return b;
}

/**
 * Arrival (scene 2/3): a time-slot client with a booking today is marked arrived; anyone else gets a WI token.
 * Either way M03 goes out with the QR link.
 */
export async function arriveOrWalkIn(opts: { tenantId: string; clientId: string; phone: string; name: string; brandId?: string; productTypeId?: string; deviceId?: string; notes?: string }) {
  const d = db();
  const br = await mainBranch(opts.tenantId);
  const today = localDate();
  let b = await d.query.bookings.findFirst({
    where: and(eq(bookings.clientId, opts.clientId), eq(bookings.serviceDate, today), inArray(bookings.state, ["booked", "arrived", "called"])),
    orderBy: asc(bookings.createdAt),
  });
  if (b?.state === "booked") b = await markArrived(b.id);
  else if (!b) {
    const token = await nextQueueToken(d, opts.tenantId, br.code, "WI", today);
    [b] = await d
      .insert(bookings)
      .values({
        tenantId: opts.tenantId, branchId: br.id, clientId: opts.clientId, kind: "walk_in", token, serviceDate: today,
        state: "arrived", arrivedAt: new Date(), publicToken: publicToken(),
        brandId: opts.brandId || null, productTypeId: opts.productTypeId || null, deviceId: opts.deviceId || null, notes: opts.notes || null,
      })
      .returning();
  } else return b; // already queued: don't send M03 twice

  const ahead = await peopleAhead(b.id);
  await enqueueMessage({
    // Nobody ahead: "go to the desk now" instead of "we'll message you". Both carry the token card image.
    tenantId: opts.tenantId, phone: opts.phone, clientId: opts.clientId, templateCode: ahead === 0 ? "M03N" : "M03", mediaKey: `card:${b.publicToken}`,
    vars: { name: opts.name.split(" ")[0], token: b.token!, ahead: ahead, wait: ahead * MINUTES_PER_CLIENT, link: `${await appUrl()}${paths.queue(b.publicToken)}` },
  });
  return b;
}

export async function markArrived(bookingId: string) {
  const [b] = await db().update(bookings).set({ state: "arrived", arrivedAt: new Date() }).where(eq(bookings.id, bookingId)).returning();
  if (b.kind === "time_slot") await startTimer({ tenantId: b.tenantId, waitingOn: "token_called", bookingId: b.id });
  return b;
}

/** Today's waiting line in call order: arrived time-slot clients first (by slot), then walk-ins (by arrival). */
export async function waitingLine(tenantId: string) {
  const br = await mainBranch(tenantId);
  const rows = await db().query.bookings.findMany({
    where: and(eq(bookings.branchId, br.id), eq(bookings.serviceDate, localDate()), inArray(bookings.state, ["arrived"])),
  });
  const ts = rows.filter((r) => r.kind === "time_slot").sort((a, b) => (a.slotStart?.getTime() ?? 0) - (b.slotStart?.getTime() ?? 0));
  const wi = rows.filter((r) => r.kind === "walk_in").sort((a, b) => (a.arrivedAt?.getTime() ?? 0) - (b.arrivedAt?.getTime() ?? 0));
  return [...ts, ...wi];
}

export async function peopleAhead(bookingId: string) {
  const b = await db().query.bookings.findFirst({ where: eq(bookings.id, bookingId) });
  if (!b) return 0;
  const line = await waitingLine(b.tenantId);
  const i = line.findIndex((x) => x.id === bookingId);
  return i < 0 ? 0 : i;
}

/** Advisor calls a token (scene 3). Tells the client on WhatsApp. */
export async function callToken(bookingId: string, staffId: string) {
  const d = db();
  const [b] = await d.update(bookings).set({ state: "called", calledAt: new Date(), calledBy: staffId }).where(eq(bookings.id, bookingId)).returning();
  await stopTimers({ bookingId, waitingOn: "token_called" });
  const c = b.clientId ? await d.query.clients.findFirst({ where: eq(clients.id, b.clientId) }) : null;
  if (c)
    await enqueueMessage({
      tenantId: b.tenantId, phone: c.phone, clientId: c.id,
      body: `📣 **It's your turn: ${b.token}**\n\nPlease come to the service desk now and show your QR code.`,
    });
  return b;
}
