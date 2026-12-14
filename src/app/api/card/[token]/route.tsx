import { eq } from "drizzle-orm";
import { ImageResponse } from "next/og";
import { db } from "@/lib/db";
import { bookings, clients } from "@/lib/db/schema";
import { appUrl, paths } from "@/lib/links";
import { mainBranch } from "@/lib/queue";
import { qrSvg } from "@/lib/qr";
import { fmtDay, fmtTime, localDate } from "@/lib/time";

/**
 * The queue token card sent on WhatsApp (4:5, 1080x1350): logo, token, QR, name and slot.
 * Public like /q/<token>: it holds only a first name and the token the advisor scans.
 */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const d = db();
  const b = await d.query.bookings.findFirst({ where: eq(bookings.publicToken, token) });
  if (!b || b.kind === "home_visit") return new Response("Not found", { status: 404 });
  const c = b.clientId ? await d.query.clients.findFirst({ where: eq(clients.id, b.clientId) }) : null;
  const br = await mainBranch(b.tenantId);
  const svg = await qrSvg(`${await appUrl()}${paths.queue(token)}`);
  const qr = `data:image/svg+xml;base64,${btoa(svg)}`;
  const first = (c?.name ?? "").trim().split(/\s+/)[0] || "";
  const when = b.kind === "time_slot" && b.slotStart
    ? `${b.serviceDate === localDate() ? "Today" : fmtDay(b.slotStart)} · ${fmtTime(b.slotStart)}`
    : "Walk-in · today";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", background: "#f4f3ef", padding: 64, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", height: "100%", background: "#ffffff", borderRadius: 48, padding: "64px 72px", boxShadow: "0 8px 40px rgba(0,0,0,0.08)" }}>
          <div style={{ display: "flex", fontSize: 44, letterSpacing: 16, color: "#141414", textTransform: "uppercase" }}>Jashanmal</div>
          <div style={{ display: "flex", fontSize: 26, color: "#6b6a66", marginTop: 8, letterSpacing: 4, textTransform: "uppercase" }}>Service Centre</div>
          <div style={{ display: "flex", width: "100%", height: 2, background: "#e7e5df", marginTop: 40 }} />
          <div style={{ display: "flex", fontSize: 40, color: "#474644", marginTop: 40 }}>{first ? `Welcome, ${first}` : "Welcome"}</div>
          <div style={{ display: "flex", fontSize: 28, color: "#6b6a66", marginTop: 28, letterSpacing: 4, textTransform: "uppercase" }}>{b.kind === "time_slot" ? "Appointment token" : "Walk-in token"}</div>
          <div style={{ display: "flex", fontSize: 150, fontWeight: 700, color: "#141414", letterSpacing: 6, lineHeight: 1.1 }}>{b.token ?? "—"}</div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} width={400} height={400} alt="" style={{ marginTop: 24 }} />
          <div style={{ display: "flex", fontSize: 30, color: "#141414", marginTop: 28, fontWeight: 700 }}>{when}</div>
          <div style={{ display: "flex", fontSize: 26, color: "#6b6a66", marginTop: 12 }}>Show this code at the service desk</div>
          <div style={{ display: "flex", flexGrow: 1 }} />
          <div style={{ display: "flex", fontSize: 26, color: "#6b6a66", textAlign: "center" }}>{`${br.name} branch`}</div>
        </div>
      </div>
    ),
    { width: 1080, height: 1350, headers: { "Cache-Control": "public, max-age=300" } },
  );
}
