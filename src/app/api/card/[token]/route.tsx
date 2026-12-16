import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { bookings, clients } from "@/lib/db/schema";
import { appUrl, paths } from "@/lib/links";
import { mainBranch } from "@/lib/queue";
import { tokenCardPng } from "@/lib/card-png";
import { fmtDay, fmtTime, localDate } from "@/lib/time";

/**
 * The queue token card sent on WhatsApp: token, QR code (the advisor scans it), name and slot.
 * Public like /q/<token>: it holds only a first name and the token. Drawn as a plain PNG in a few
 * milliseconds (see tokenCardPng), well inside the Worker's CPU limit.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const d = db();
  const b = await d.query.bookings.findFirst({ where: eq(bookings.publicToken, token) });
  if (!b || b.kind === "home_visit") return new Response("Not found", { status: 404 });
  const [c, br, base] = await Promise.all([
    b.clientId ? d.query.clients.findFirst({ where: eq(clients.id, b.clientId) }) : null,
    mainBranch(b.tenantId),
    appUrl(),
  ]);
  const first = (c?.name ?? "").trim().split(/\s+/)[0] || "";
  const when = b.kind === "time_slot" && b.slotStart
    ? `${b.serviceDate === localDate() ? "Today" : fmtDay(b.slotStart).replace(/,/g, "")} ${fmtTime(b.slotStart)}`
    : "Walk-in today";
  const png = await tokenCardPng({
    brand: "Jashanmal", token: b.token ?? "", qrText: `${base}${paths.queue(token)}`, first, when,
    kindLabel: b.kind === "time_slot" ? "Appointment token" : "Walk-in token", footer: `${br.name} branch`,
  });
  return new Response(png.slice().buffer as ArrayBuffer, { headers: { "content-type": "image/png", "cache-control": "public, max-age=300" } });
}
