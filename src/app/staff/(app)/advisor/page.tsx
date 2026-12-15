import Link from "next/link";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/session";
import { canAct } from "@/lib/domain/roles";
import { db } from "@/lib/db";
import { bookings, brands, clients, jobs, productTypes, slaTimers } from "@/lib/db/schema";
import { waitingLine } from "@/lib/queue";
import { fmtTime, localDate, minutesAgo } from "@/lib/time";
import { Button, ButtonLink, Card, CardHeader, SlaTimer, StatusPill, TokenBadge } from "@/components/ui";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { TagListener } from "@/components/staff/TagListener";
import { AdvisorScan } from "./AdvisorScan";
import { CueOnChange, CueOnIncrease } from "@/components/feedback/Cues";
import { callBooking, callNext, markNoShow } from "./actions";

export const metadata = { title: "Advisor" };

const TABS = [["queue", "Queue"], ["collect", "Collection"], ["home", "Home visits"]] as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const s = await requireStaff(["advisor", "supervisor", "store_manager", "admin"]);
  const tab = (await searchParams).tab ?? "queue";
  const viewOnly = !canAct(s.role, "desk");
  return (
    <div className={`flex flex-col gap-4 ${viewOnly ? "view-only" : ""}`}>
      {viewOnly && <p className="inset body-sm"><b>View only.</b> The front desk calls tokens and checks clients in; you can follow the queue here.</p>}
      <LiveRefresh />
      <TagListener />
      <div className="flex flex-wrap items-center gap-3">
        <nav className="seg" aria-label="Front desk">
          {TABS.map(([k, l]) => <Link key={k} href={`/staff/advisor?tab=${k}`} aria-current={tab === k ? "true" : undefined}>{l}</Link>)}
        </nav>
        <span className="flex-1" />
        <ButtonLink href="/staff/advisor/checkin/new" variant="secondary" size="sm" className="desk-act">New check-in without token</ButtonLink>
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

async function productNames(tenantId: string) {
  const d = db();
  const [bs, pts] = await Promise.all([d.query.brands.findMany({ where: eq(brands.tenantId, tenantId) }), d.query.productTypes.findMany()]);
  return (b: { brandId: string | null; productTypeId: string | null }) =>
    [bs.find((x) => x.id === b.brandId)?.name, pts.find((x) => x.id === b.productTypeId)?.name].filter(Boolean).join(" ") || "Not chosen yet";
}

/** Matches canvas A1: called-to-desk card + "Call next" on the left, the waiting table on the right. */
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
  const timers = [...line, ...atDesk].length
    ? await d.query.slaTimers.findMany({ where: and(inArray(slaTimers.bookingId, [...line, ...atDesk].map((b) => b.id)), eq(slaTimers.waitingOn, "token_called")) })
    : [];
  const nm = await names([...line, ...atDesk, ...upcoming].map((b) => b.clientId));
  const product = await productNames(tenantId);
  const [current, ...others] = atDesk;
  const slots = line.filter((b) => b.kind === "time_slot").length;

  return (
    <div className="grid items-start gap-4 md:grid-cols-[320px_1fr] lg:grid-cols-[360px_1fr] lg:gap-5">
      {/* A token called (or recalled) at the desk: call chime. A new client joining the line: soft alert. */}
      <CueOnChange value={current ? `${current.id}:${current.calledAt?.getTime() ?? 0}` : null} kind="call" />
      <CueOnIncrease count={line.length} kind="alert" />
      <section className="flex flex-col gap-3">
        {current ? (
          <div className="card flex flex-col gap-3" style={{ border: "2px solid var(--ink)" }}>
            <div className="flex items-center justify-between">
              <span className="eyebrow">{current.state === "serving" ? "At the desk" : "Called to the desk"}</span>
              {current.calledAt && <span className="body-sm subtle num">{fmtTime(current.calledAt)}</span>}
            </div>
            <div><TokenBadge token={current.token ?? ""} size="xl" className="text-[44px]!" /></div>
            <div>
              <div className="h3">{nm.get(current.clientId ?? "") ?? "Client"}</div>
              <div className="body-sm muted">{product(current)} · {current.kind === "time_slot" && current.slotStart ? `${fmtTime(current.slotStart)} slot` : "Walk-in"}</div>
            </div>
            <ButtonLink href={`/staff/advisor/checkin/${current.id}`} size="lg" block className="desk-act">Start check-in</ButtonLink>
            <div className="desk-act grid grid-cols-2 gap-2">
              <form action={async () => { "use server"; await callBooking(current.id); }}><Button variant="secondary" block>Recall</Button></form>
              <form action={async () => { "use server"; await markNoShow(current.id); }}><Button variant="secondary" block>No-show</Button></form>
            </div>
          </div>
        ) : (
          <div className="card flex flex-col gap-1">
            <span className="eyebrow">At the desk</span>
            <p className="body-sm muted">No one yet. Call the next token, then scan the client&apos;s QR code.</p>
          </div>
        )}
        <form className="desk-act" action={async () => { "use server"; await callNext(); }}>
          <Button variant="accent" size="xl" block disabled={!line.length}>{line.length ? `Call next · ${line[0].token}` : "No one waiting"}</Button>
        </form>
        <div className="desk-act"><AdvisorScan /></div>
        {others.length > 0 && (
          <div className="card card-flush">
            <div className="card-hd"><span className="eyebrow">Also called</span></div>
            {others.map((b) => (
              <div key={b.id} className="row">
                <TokenBadge token={b.token ?? ""} />
                <span className="row-main body-sm">{nm.get(b.clientId ?? "") ?? "Client"}</span>
                <ButtonLink href={`/staff/advisor/checkin/${b.id}`} size="sm" variant="secondary" className="desk-act">Check in</ButtonLink>
              </div>
            ))}
          </div>
        )}
        <p className="inset body-sm muted">Priority rule: a time-slot client who has checked in is called before walk-ins.</p>
      </section>

      <section className="card card-flush">
        <div className="card-hd">
          <span className="h3">Waiting · {line.length}</span>
          <span className="flex gap-2">
            <span className="pill pill-plain" data-tone="accent">{slots} slot{slots === 1 ? "" : "s"}</span>
            <span className="pill pill-plain">{line.length - slots} walk-in{line.length - slots === 1 ? "" : "s"}</span>
          </span>
        </div>
        {line.length + upcoming.length === 0 ? (
          <p className="card-bd body-sm muted">No one is waiting. New tokens appear here as clients arrive.</p>
        ) : (
          <table className="t t-stack">
            <thead><tr><th>Token</th><th>Client</th><th className="hidden lg:table-cell">Product</th><th>Checked in</th><th>Waiting</th><th /></tr></thead>
            <tbody>
              {line.map((b) => {
                const t = timers.find((x) => x.bookingId === b.id && !x.stoppedAt);
                return (
                  <tr key={b.id}>
                    <td><TokenBadge token={b.token ?? ""} /></td>
                    <td><div className="font-semibold">{nm.get(b.clientId ?? "") ?? "Client"}</div><div className="body-sm muted">{b.kind === "time_slot" && b.slotStart ? `${fmtTime(b.slotStart)} slot` : "Walk-in"}</div></td>
                    <td className="t-hide-sm hidden lg:table-cell">{product(b)}</td>
                    <td className="num">{fmtTime(b.arrivedAt ?? b.createdAt)}</td>
                    <td>{t ? <SlaTimer startedAt={t.startedAt} dueAt={t.dueAt} /> : <span className="body-sm muted">{minutesAgo(b.arrivedAt ?? b.createdAt)} min</span>}</td>
                    <td style={{ textAlign: "end" }}><form className="desk-act" action={async () => { "use server"; await callBooking(b.id); }}><Button size="sm" variant="secondary">Call</Button></form></td>
                  </tr>
                );
              })}
              {upcoming.map((b) => (
                <tr key={b.id}>
                  <td><TokenBadge token={b.token ?? ""} /></td>
                  <td><div className="font-semibold">{nm.get(b.clientId ?? "") ?? "Client"}</div><div className="body-sm muted">{b.slotStart ? `${fmtTime(b.slotStart)} slot` : ""} · not arrived</div></td>
                  <td className="t-hide-sm hidden lg:table-cell">{product(b)}</td>
                  <td className="t-hide-sm">–</td>
                  <td><StatusPill tone="neutral">Booked</StatusPill></td>
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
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
    <Link href={`/staff/jobs/${j.id}`} className="row" style={{ textDecoration: "none", color: "inherit", alignItems: "flex-start" }}>
      <span className="row-main flex flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2"><b className="num">{j.number}</b><StatusPill status={j.status} /></span>
        <span className="body-sm truncate">{j.clientName}</span>
      </span>
      {j.readyAt && <span className="body-sm subtle" style={{ whiteSpace: "nowrap" }}>{minutesAgo(j.readyAt)} min</span>}
    </Link>
  );
  return (
    <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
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
