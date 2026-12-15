import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { bookings, jobs } from "@/lib/db/schema";
import { appUrl, paths } from "@/lib/links";
import { MINUTES_PER_CLIENT, mainBranch, peopleAhead } from "@/lib/queue";
import { qrSvg } from "@/lib/qr";
import { fmtDay, fmtTime, localDate } from "@/lib/time";
import { ButtonLink, Card, TokenBadge } from "@/components/ui";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { CueOnce } from "@/components/feedback/Cues";

export const metadata = { title: "Your queue token" };

/** The QR token (scenes 1-3). Public by design: it holds no personal data, only the token the advisor scans. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const d = db();
  const b = await d.query.bookings.findFirst({ where: eq(bookings.publicToken, token) });
  if (!b || b.kind === "home_visit") notFound();
  const br = await mainBranch(b.tenantId);
  const url = `${await appUrl()}${paths.queue(token)}`;
  const svg = await qrSvg(url);
  const ahead = b.state === "arrived" ? await peopleAhead(b.id) : 0;
  const job = await d.query.jobs.findFirst({ where: eq(jobs.bookingId, b.id) });
  const isToday = b.serviceDate === localDate();

  let headline = "";
  let sub = "";
  if (b.state === "booked") {
    headline = isToday && b.slotStart ? `Today at ${fmtTime(b.slotStart)}` : b.slotStart ? `${fmtDay(b.slotStart)} at ${fmtTime(b.slotStart)}` : "Booked";
    sub = "When you arrive, scan the QR code at the entrance or show this code at the desk.";
  } else if (b.state === "arrived") {
    headline = ahead === 0 ? "You're next" : `${ahead} ${ahead === 1 ? "person" : "people"} ahead`;
    sub = ahead === 0 ? "Nobody is ahead of you. Please go to the service desk and show this code." : `About ${ahead * MINUTES_PER_CLIENT} min. We'll message you on WhatsApp when it's your turn.`;
  } else if (b.state === "called") {
    headline = "It's your turn";
    sub = "Please go to the service desk and show this code.";
  } else {
    headline = "You've been served";
    sub = job ? "Follow your repair on the tracking page." : "Thank you for visiting.";
  }

  return (
    <>
      <LiveRefresh />
      {/* Called to the desk: chime and vibrate the client's phone once (again on a recall). */}
      {b.state === "called" && <CueOnce kind="call" id={`called-${b.id}-${b.calledAt?.getTime() ?? 0}`} />}
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="eyebrow">{b.kind === "time_slot" ? "Time slot token" : "Walk-in token"}</span>
        <TokenBadge token={b.token ?? "—"} size="xl" />
        <div className="h2" style={b.state === "called" ? { color: "var(--success)" } : undefined}>{headline}</div>
        <p className="muted body-sm" style={{ maxWidth: 300 }}>{sub}</p>
      </div>
      {(b.state === "booked" || b.state === "arrived" || b.state === "called") && (
        <Card className="mx-auto flex w-full max-w-xs flex-col items-center gap-2 p-4">
          <div className="w-full" aria-label={`QR code for token ${b.token}`} dangerouslySetInnerHTML={{ __html: svg }} />
          <span className="body-sm subtle">Show this to the advisor</span>
        </Card>
      )}
      {job && <ButtonLink href={paths.track(job.publicToken)} size="lg" block>Track my repair</ButtonLink>}
      <p className="body-sm subtle text-center">{br.name} · {br.address}</p>
    </>
  );
}
