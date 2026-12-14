import Link from "next/link";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { bookings, brands, clients, jobs, productTypes, slaTimers } from "@/lib/db/schema";
import { waitingLine } from "@/lib/queue";
import { fmtTime, localDate, minutesAgo } from "@/lib/time";
import { Button, ButtonLink, Card, CardHeader, SlaTimer, StatusPill, TokenBadge } from "@/components/ui";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { TagListener } from "@/components/staff/TagListener";
import { AdvisorScan } from "./AdvisorScan";
import { callBooking, callNext, markNoShow } from "./actions";

export const metadata = { title: "Advisor" };

const TABS = [["queue", "Queue"], ["collect", "Collection & counter"], ["home", "Home visits"]] as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const s = await requireStaff(["advisor", "supervisor", "store_manager", "admin"]);
  const tab = (await searchParams).tab ?? "queue";
  return (
    <div className="flex flex-col gap-5">
      <LiveRefresh />
      <TagListener />
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h2">Front desk</h1>
        <nav className="seg">
          {TABS.map(([k, l]) => <Link key={k} href={`/staff/advisor?tab=${k}`} aria-current={tab === k ? "true" : undefined}>{l}</Link>)}
        </nav>
        <span className="spacer flex-1" />
        <ButtonLink href="/staff/advisor/checkin/new" variant="secondary" size="sm">Check in without token</ButtonLink>
      </div>
      {tab === "queue" ? <Queue tenantId={s.tenantId} /> : tab === "collect" ? <Collection tenantId={s.tenantId} /> : <HomeVisits tenantId={s.tenantId} />}
    </div>
  );
}

async function names(ids: (string | null)[]) {
  const list = ids.filter(Boolean) as string[];
  if (!list.length) return new Map<string, string>();
  const cs = await db().query.clients.findMany({ where: inArray(clients.id, list) });
  return new Map(cs.map((c) => [c.id, c.name ?? c.phone]));
}

async function Queue({ tenantId }: { tenantId: string }) {
  const d = db();
  const line = await waitingLine(tenantId);
  const atDesk = await d.query.bookings.findMany({
    where: and(eq(bookings.tenantId, tenantId), eq(bookings.serviceDate, localDate()), inArray(bookings.state, ["called", "serving"])),
    orderBy: desc(bookings.calledAt),
  });
  const upcoming = await d.query.bookings.findMany({
    where: and(eq(bookings.tenantId, tenantId), eq(bookings.serviceDate, localDate()), eq(bookings.state, "booked"), eq(bookings.kind, "time_slot")),
    orderBy: asc(bookings.slotStart),
  });
  const timers = line.length
    ? await d.query.slaTimers.findMany({ where: and(inArray(slaTimers.bookingId, line.map((b) => b.id)), eq(slaTimers.waitingOn, "token_called")) })
    : [];
  const nm = await names([...line, ...atDesk, ...upcoming].map((b) => b.clientId));

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
      <div className="flex flex-col gap-5">
        <Card flush>
          <CardHeader
            title={`Waiting (${line.length})`}
            action={<form action={async () => { "use server"; await callNext(); }}><Button variant="accent" disabled={!line.length}>Call next</Button></form>}
          />
          <div className="list">
            {line.length === 0 && <p className="row muted body-sm">No one is waiting. Time-slot clients go first once they&apos;ve checked in.</p>}
            {line.map((b, i) => {
              const t = timers.find((x) => x.bookingId === b.id && !x.stoppedAt);
              return (
                <div key={b.id} className="row">
                  <span className="num subtle" style={{ width: 18 }}>{i + 1}</span>
                  <TokenBadge token={b.token ?? ""} />
                  <div className="row-main">
                    <div className="font-semibold">{nm.get(b.clientId ?? "") ?? "Client"}</div>
                    <div className="body-sm muted">
                      {b.kind === "time_slot" ? `Slot ${b.slotStart ? fmtTime(b.slotStart) : ""}` : "Walk-in"} · waiting {minutesAgo(b.arrivedAt ?? b.createdAt)} min
                    </div>
                  </div>
                  {t && <SlaTimer startedAt={t.startedAt} dueAt={t.dueAt} />}
                  <form action={async () => { "use server"; await callBooking(b.id); }}><Button size="sm" variant="secondary">Call</Button></form>
                </div>
              );
            })}
          </div>
        </Card>
        <Card flush>
          <CardHeader title="At the desk" />
          <div className="list">
            {atDesk.length === 0 && <p className="row muted body-sm">Call a token, then scan the client&apos;s QR code.</p>}
            {atDesk.map((b) => (
              <div key={b.id} className="row">
                <TokenBadge token={b.token ?? ""} />
                <div className="row-main">
                  <div className="font-semibold">{nm.get(b.clientId ?? "") ?? "Client"}</div>
                  <div className="body-sm muted">{b.state === "called" ? `Called ${b.calledAt ? fmtTime(b.calledAt) : ""}` : "Checking in"}</div>
                </div>
                <form action={async () => { "use server"; await markNoShow(b.id); }}><Button size="sm" variant="ghost">No show</Button></form>
                <ButtonLink href={`/staff/advisor/checkin/${b.id}`} size="sm">Check in</ButtonLink>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <div className="flex flex-col gap-5">
        <AdvisorScan />
        <Card flush>
          <CardHeader title="Booked later today" />
          <div className="list">
            {upcoming.length === 0 && <p className="row muted body-sm">No more bookings today.</p>}
            {upcoming.map((b) => (
              <div key={b.id} className="row">
                <TokenBadge token={b.token ?? ""} />
                <div className="row-main body-sm">{nm.get(b.clientId ?? "") ?? "Client"}</div>
                <span className="num body-sm">{b.slotStart ? fmtTime(b.slotStart) : ""}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

async function jobRows(tenantId: string, statuses: string[]) {
  const d = db();
  const js = await d.query.jobs.findMany({
    where: and(eq(jobs.tenantId, tenantId), inArray(jobs.status, statuses as never[])),
    orderBy: desc(jobs.updatedAt),
    limit: 50,
  });
  const nm = await names(js.map((j) => j.clientId));
  return js.map((j) => ({ ...j, clientName: nm.get(j.clientId) ?? "" }));
}

async function Collection({ tenantId }: { tenantId: string }) {
  const ready = await jobRows(tenantId, ["ready", "quote_declined", "not_repairable"]);
  const toPay = await jobRows(tenantId, ["quote_approved"]);
  const Row = ({ j }: { j: (typeof ready)[number] }) => (
    <Link href={`/staff/jobs/${j.id}`} className="row" style={{ textDecoration: "none", color: "inherit" }}>
      <b className="num">{j.number}</b>
      <span className="row-main">{j.clientName}</span>
      <StatusPill status={j.status} />
      {j.readyAt && <span className="body-sm subtle">{minutesAgo(j.readyAt)} min</span>}
    </Link>
  );
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card flush>
        <CardHeader title={`Ready to collect (${ready.length})`} action={<span className="body-sm muted">Tap the tag to open</span>} />
        <div className="list">{ready.length ? ready.map((j) => <Row key={j.id} j={j} />) : <p className="row muted body-sm">Nothing waiting.</p>}</div>
      </Card>
      <Card flush>
        <CardHeader title={`Approved, awaiting payment (${toPay.length})`} />
        <div className="list">{toPay.length ? toPay.map((j) => <Row key={j.id} j={j} />) : <p className="row muted body-sm">No counter payments due.</p>}</div>
      </Card>
    </div>
  );
}

async function HomeVisits({ tenantId }: { tenantId: string }) {
  const d = db();
  const rows = await d.query.bookings.findMany({ where: and(eq(bookings.tenantId, tenantId), eq(bookings.kind, "home_visit")), orderBy: desc(bookings.createdAt), limit: 50 });
  const nm = await names(rows.map((b) => b.clientId));
  const bs = await d.query.brands.findMany({ where: eq(brands.tenantId, tenantId) });
  const pts = rows.some((r) => r.productTypeId) ? await d.query.productTypes.findMany({ where: inArray(productTypes.id, rows.map((r) => r.productTypeId).filter(Boolean) as string[]) }) : [];
  return (
    <Card flush>
      <CardHeader title={`Home visit requests (${rows.length})`} action={<span className="body-sm muted">Dispatch comes in the full system</span>} />
      <div className="list">
        {rows.length === 0 && <p className="row muted body-sm">No requests yet. Clients request visits from the booking page.</p>}
        {rows.map((b) => (
          <div key={b.id} className="row">
            <div className="row-main">
              <div className="font-semibold">{nm.get(b.clientId ?? "")} · {bs.find((x) => x.id === b.brandId)?.name} {pts.find((p) => p.id === b.productTypeId)?.name}</div>
              <div className="body-sm muted">{b.homeVisit?.address} · preferred {b.homeVisit?.preferredDate ?? "any day"} · warranty {b.homeVisit?.underWarranty === undefined ? "unknown" : b.homeVisit.underWarranty ? "yes" : "no"}</div>
              {b.notes && <div className="body-sm">{b.notes}</div>}
            </div>
            <StatusPill tone="info">New</StatusPill>
          </div>
        ))}
      </div>
    </Card>
  );
}
