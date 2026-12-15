import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { bookings, branches, tenants } from "@/lib/db/schema";

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/[\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");

// "Add to calendar" link in the booking confirmation (M01): a one-event .ics file for the slot.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const d = db();
  const b = await d.query.bookings.findFirst({ where: eq(bookings.publicToken, token) });
  if (!b?.slotStart || !b.slotEnd) return new Response("Not found", { status: 404 });
  const [br, t] = await Promise.all([
    d.query.branches.findFirst({ where: eq(branches.id, b.branchId) }),
    d.query.tenants.findFirst({ where: eq(tenants.id, b.tenantId) }),
  ]);
  const name = `${t?.name ?? "Service"} service visit (${b.token})`;
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Aftersales OS//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${b.id}@aftersales-os`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(b.slotStart)}`, `DTEND:${stamp(b.slotEnd)}`,
    `SUMMARY:${esc(name)}`, `LOCATION:${esc(br?.address ?? br?.name ?? "")}`,
    `DESCRIPTION:${esc(`Token ${b.token}. When you arrive, reply HERE on WhatsApp.`)}`,
    "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", `DESCRIPTION:${esc(name)}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
  return new Response(ics, { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="visit-${b.token}.ics"` } });
}
