import { eq } from "drizzle-orm";
import { ImageResponse } from "next/og";
import { db, env } from "@/lib/db";
import { bookings, clients } from "@/lib/db/schema";
import { appUrl, paths } from "@/lib/links";
import { mainBranch } from "@/lib/queue";
import { qrSvg } from "@/lib/qr";
import { fmtDay, fmtTime, localDate } from "@/lib/time";

/**
 * The queue token card sent on WhatsApp (4:5, 1080x1350): logo, token, QR, name and slot.
 * Public like /q/<token>: it holds only a first name and the token the advisor scans.
 */
/** The stacked Jashanmal logo as a data URL, read from the static assets (no self-fetch over the internet). */
async function logoDataUrl(req: Request): Promise<string | null> {
  const url = new URL("/brand/jashanmal-stacked.png", req.url);
  try {
    const assets = env().ASSETS as Fetcher | undefined;
    let res = assets ? await assets.fetch(url).catch(() => null) : null;
    if (!res?.ok) res = await fetch(url); // `next dev` has no assets binding
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return `data:image/png;base64,${btoa(bin)}`;
  } catch {
    return null;
  }
}

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const d = db();
  const b = await d.query.bookings.findFirst({ where: eq(bookings.publicToken, token) });
  if (!b || b.kind === "home_visit") return new Response("Not found", { status: 404 });
  const c = b.clientId ? await d.query.clients.findFirst({ where: eq(clients.id, b.clientId) }) : null;
  const br = await mainBranch(b.tenantId);
  const svg = await qrSvg(`${await appUrl()}${paths.queue(token)}`);
  const qr = `data:image/svg+xml;base64,${btoa(svg)}`;
  const logo = await logoDataUrl(req);
  const first = (c?.name ?? "").trim().split(/\s+/)[0] || "";
  const when = b.kind === "time_slot" && b.slotStart
    ? `${b.serviceDate === localDate() ? "Today" : fmtDay(b.slotStart)} · ${fmtTime(b.slotStart)}`
    : "Walk-in · today";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", background: "#f4f3ef", padding: 64, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", height: "100%", background: "#ffffff", borderRadius: 48, padding: "64px 72px", boxShadow: "0 8px 40px rgba(0,0,0,0.08)" }}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} width={136} height={160} alt="Jashanmal" />
          ) : (
            <div style={{ display: "flex", fontSize: 44, letterSpacing: 16, color: "#001d55", textTransform: "uppercase" }}>Jashanmal</div>
          )}
          <div style={{ display: "flex", fontSize: 24, color: "#6b6a66", marginTop: 16, letterSpacing: 4, textTransform: "uppercase" }}>Service Centre</div>
          <div style={{ display: "flex", width: "100%", height: 2, background: "#e7e5df", marginTop: 32 }} />
          <div style={{ display: "flex", fontSize: 40, color: "#474644", marginTop: 32 }}>{first ? `Welcome, ${first}` : "Welcome"}</div>
          <div style={{ display: "flex", fontSize: 28, color: "#6b6a66", marginTop: 28, letterSpacing: 4, textTransform: "uppercase" }}>{b.kind === "time_slot" ? "Appointment token" : "Walk-in token"}</div>
          <div style={{ display: "flex", fontSize: 150, fontWeight: 700, color: "#001d55", letterSpacing: 6, lineHeight: 1.1 }}>{b.token ?? "—"}</div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} width={360} height={360} alt="" style={{ marginTop: 16 }} />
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
