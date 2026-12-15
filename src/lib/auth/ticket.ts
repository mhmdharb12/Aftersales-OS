import "server-only";
import { env } from "../db";
import { hmac, timingSafeEqual } from "./crypto";

// A short-lived proof that this phone passed the WhatsApp code in this form. The kiosk keeps no session,
// so the booking step carries this ticket instead of asking for a second code.
const TTL_MS = 30 * 60 * 1000;

export async function issueTicket(tenantId: string, phone: string) {
  const exp = Date.now() + TTL_MS;
  return `${exp}.${await hmac(env().AUTH_SECRET, `intake|${tenantId}|${phone}|${exp}`)}`;
}

export async function checkTicket(tenantId: string, phone: string, ticket: string | undefined) {
  if (!ticket) return false;
  const [exp, mac] = ticket.split(".");
  if (!exp || !mac || Number(exp) < Date.now()) return false;
  return timingSafeEqual(mac, await hmac(env().AUTH_SECRET, `intake|${tenantId}|${phone}|${exp}`));
}
