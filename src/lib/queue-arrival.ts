import "server-only";
import { and, eq, gte, lt, lte } from "drizzle-orm";
import { db } from "./db";
import { bookings, clients } from "./db/schema";
import { enqueueMessage } from "./messaging/outbox";
import { arriveOrWalkIn } from "./queue";
import { localDate } from "./time";

/** "HERE", "I'm here", "arrived", "وصلت": a client telling us they are at the service center. */
export const isArrivalReply = (body: string) => /^\s*(here|i'?m here|i am here|arrived|i arrived|i have arrived|وصلت|انا هنا)(?![a-z])/i.test(body.trim());

/**
 * Cron, once a minute: 5 minutes before a slot the client is asked to reply HERE when they arrive;
 * if they haven't arrived by the slot time, the same message goes again.
 */
export async function arrivalPings(now = new Date()) {
  const d = db();
  const due = await d.query.bookings.findMany({
    where: and(eq(bookings.kind, "time_slot"), eq(bookings.state, "booked"), lt(bookings.arrivalPings, 2),
      lte(bookings.slotStart, new Date(now.getTime() + 5 * 60_000)), gte(bookings.slotStart, new Date(now.getTime() - 30 * 60_000))),
    limit: 50,
  });
  let sent = 0;
  for (const b of due) {
    const atSlot = b.slotStart! <= now;
    if (b.arrivalPings === 1 && !atSlot) continue; // first ping went out; wait for the slot time
    const c = b.clientId ? await d.query.clients.findFirst({ where: eq(clients.id, b.clientId) }) : null;
    if (c) {
      await enqueueMessage({ tenantId: b.tenantId, phone: c.phone, clientId: c.id, templateCode: "M02H", vars: { when: atSlot ? "now" : "in 5 minutes", token: b.token ?? "" } });
      sent++;
    }
    // Skipping straight to 2 when we're already past the slot avoids a double message.
    await d.update(bookings).set({ arrivalPings: atSlot ? 2 : 1 }).where(eq(bookings.id, b.id));
  }
  return sent;
}

/** A client replied HERE: put today's booking in the queue (sends the token card, as at the entrance QR). */
export async function arriveByReply(tenantId: string, phone: string) {
  const d = db();
  const c = await d.query.clients.findFirst({ where: and(eq(clients.tenantId, tenantId), eq(clients.phone, phone)) });
  if (!c) return false;
  const b = await d.query.bookings.findFirst({ where: and(eq(bookings.clientId, c.id), eq(bookings.serviceDate, localDate()), eq(bookings.state, "booked")) });
  if (!b) return false;
  await arriveOrWalkIn({ tenantId, clientId: c.id, phone: c.phone, name: c.name ?? "" });
  return true;
}
