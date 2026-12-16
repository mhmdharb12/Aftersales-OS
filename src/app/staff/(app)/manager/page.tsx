import Link from "next/link";
import { and, desc, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { bookings, feedback, jobEvents, jobs, messages, payments, slaTimers } from "@/lib/db/schema";
import { boardJobs, myNotifications } from "@/lib/jobs/board";
import { waitingLine } from "@/lib/queue";
import { CLIENT_GROUPS, statusDef } from "@/lib/domain/statuses";
import { atLocal, fmtWhen, localDate } from "@/lib/time";
import { Card, CardHeader, Stat, StatusPill, TokenBadge } from "@/components/ui";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { JobCard } from "@/components/staff/JobCard";
import { NotificationList } from "@/components/staff/Notifications";
import { DemoReset } from "./DemoReset";
import { Delivery } from "./Delivery";
import { maskPhone } from "@/lib/auth/otp";
import { maskCodes } from "@/lib/messaging/mask";

export const metadata = { title: "Store dashboard" };

/** The presenter's screen (scene 16): today's floor, SLA breaches, ratings, and every job's audit trail one tap away. */
export default async function Page() {
  const s = await requireStaff(["store_manager", "admin"]);
  const d = db();
  const t = s.tenantId;
  const dayStart = atLocal(localDate(), "00:00");
  const [failed, todayJobs, todayBookings, open, line, overdue, ratings, paid, outMsgs, recent, alerts] = await Promise.all([
    // WhatsApp messages that didn't go out since yesterday (with the bridge's reason).
    d.query.messages.findMany({ where: and(eq(messages.tenantId, t), eq(messages.state, "failed"), gte(messages.createdAt, new Date(dayStart.getTime() - 86400_000))), orderBy: desc(messages.createdAt), limit: 10 }),
    d.query.jobs.findMany({ where: and(eq(jobs.tenantId, t), gte(jobs.createdAt, dayStart)) }),
    d.query.bookings.findMany({ where: and(eq(bookings.tenantId, t), eq(bookings.serviceDate, localDate())) }),
    boardJobs(t),
    waitingLine(t),
    d.query.slaTimers.findMany({ where: and(eq(slaTimers.tenantId, t), isNull(slaTimers.stoppedAt), lt(slaTimers.dueAt, new Date())) }),
    d.select({ stars: feedback.stars, comment: feedback.comment, createdAt: feedback.createdAt, number: jobs.number, jobId: jobs.id }).from(feedback).innerJoin(jobs, eq(jobs.id, feedback.jobId)).where(eq(jobs.tenantId, t)).orderBy(desc(feedback.createdAt)).limit(8),
    d.select({ amount: payments.amount }).from(payments).innerJoin(jobs, eq(jobs.id, payments.jobId)).where(and(eq(jobs.tenantId, t), eq(payments.state, "succeeded"), gte(payments.paidAt, dayStart))),
    d.query.messages.findMany({ where: and(eq(messages.tenantId, t), gte(messages.createdAt, dayStart)) }),
    d.select({ id: jobEvents.id, jobId: jobEvents.jobId, type: jobEvents.type, toStatus: jobEvents.toStatus, note: jobEvents.note, createdAt: jobEvents.createdAt, number: jobs.number })
      .from(jobEvents).innerJoin(jobs, eq(jobs.id, jobEvents.jobId)).where(eq(jobs.tenantId, t)).orderBy(desc(jobEvents.createdAt)).limit(14),
    myNotifications(t, s.userId, "store_manager", 10),
  ]);
  const avg = ratings.length ? (ratings.reduce((a, r) => a + r.stars, 0) / ratings.length).toFixed(1) : "–";
  const serving = todayBookings.filter((b) => b.state === "called" || b.state === "serving");
  const overdueJobs = open.filter((j) => j.overdue);
  const groups = CLIENT_GROUPS.filter((g) => !["booked", "collected"].includes(g.code));
  const maxLane = Math.max(1, ...groups.map((g) => open.filter((j) => j.group === g.code).length));
  void inArray;

  return (
    <div className="flex flex-col gap-5">
      <LiveRefresh />
      <div className="flex items-center justify-between"><h1 className="h3">Al Qusais today</h1><span className="body-sm subtle">Live</span></div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Visitors today" value={todayBookings.filter((b) => b.kind !== "home_visit").length} sub={`${todayBookings.filter((b) => b.kind === "walk_in").length} walk-in · ${todayBookings.filter((b) => b.kind === "time_slot").length} slot`} />
        <Stat label="Jobs opened" value={todayJobs.length} sub={`${open.length} open in total`} />
        <Stat label="SLA breaches" value={overdue.length} tone={overdue.length ? "danger" : undefined} sub="open and overdue" />
        <Stat label="Avg rating" value={avg} sub={`${ratings.length} ratings`} />
        <Stat label="Paid today" value={paid.reduce((a, p) => a + p.amount, 0).toLocaleString("en-US")} sub="AED" />
        <Stat label="WhatsApp today" value={outMsgs.filter((m) => m.direction === "out").length} sub={`${outMsgs.filter((m) => m.direction === "in").length} replies in`} />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card flush>
          <CardHeader title="Queue" action={<Link href="/display/queue" className="body-sm">Open display</Link>} />
          <div className="list">
            {serving.map((b) => <div key={b.id} className="row"><TokenBadge token={b.token ?? ""} /><span className="row-main body-sm">At the desk</span></div>)}
            {line.map((b, i) => <div key={b.id} className="row"><TokenBadge token={b.token ?? ""} /><span className="row-main body-sm">{i === 0 ? "Next" : `#${i + 1}`} · {b.kind === "time_slot" ? "slot" : "walk-in"}</span></div>)}
            {!serving.length && !line.length && <p className="row body-sm muted">No one waiting.</p>}
          </div>
        </Card>
        <Card flush>
          <CardHeader title="Workshop" />
          <div className="flex flex-col gap-3 p-4">
            {groups.map((g) => {
              const n = open.filter((j) => j.group === g.code).length;
              return (
                <div key={g.code} className="flex items-center gap-3">
                  <span className="body-sm" style={{ width: 150 }}>{g.label}</span>
                  <div className="bar flex-1"><i style={{ width: `${(n / maxLane) * 100}%` }} /></div>
                  <span className="num body-sm" style={{ width: 24, textAlign: "end" }}>{n}</span>
                </div>
              );
            })}
          </div>
        </Card>
        <Card flush>
          <CardHeader title={`Overdue (${overdueJobs.length})`} />
          <div className="flex flex-col gap-2 p-3">{overdueJobs.length ? overdueJobs.map((j) => <JobCard key={j.id} j={j} />) : <p className="body-sm muted">Nothing overdue.</p>}</div>
        </Card>
      </div>

      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card flush>
          <CardHeader title="Live activity" />
          <div className="list">
            {recent.map((e) => (
              <Link key={e.id} href={`/staff/jobs/${e.jobId}`} className="row flex-col" style={{ textDecoration: "none", color: "inherit", minHeight: 48, alignItems: "stretch", gap: 4 }}>
                <span className="flex flex-wrap items-center gap-2">
                  <b className="num body-sm">{e.number}</b>
                  {e.type === "status" && e.toStatus ? <StatusPill status={e.toStatus as never}>{statusDef(e.toStatus as never)?.label}</StatusPill> : <span className="pill pill-plain" style={{ height: 22 }}>{e.type}</span>}
                  <span className="tl-time ms-auto">{fmtWhen(e.createdAt)}</span>
                </span>
                {e.note && <span className="body-sm muted line-clamp-2" style={{ overflowWrap: "anywhere" }}>{e.note}</span>}
              </Link>
            ))}
          </div>
        </Card>
        <div className="flex flex-col gap-5">
          <Card flush>
            <CardHeader title="Ratings" />
            <div className="list">
              {ratings.length === 0 && <p className="row body-sm muted">No ratings yet.</p>}
              {ratings.map((r, i) => (
                <Link key={i} href={`/staff/jobs/${r.jobId}`} className="row" style={{ textDecoration: "none", color: "inherit" }}>
                  <span style={{ color: "#c9a227" }}>{"★".repeat(r.stars)}<span style={{ color: "#d8d4cc" }}>{"★".repeat(5 - r.stars)}</span></span>
                  <span className="row-main body-sm">{r.number}{r.comment ? ` · "${r.comment}"` : ""}</span>
                  {r.stars <= 3 && <StatusPill tone="danger" dot={false}>Low</StatusPill>}
                </Link>
              ))}
            </div>
          </Card>
          <Delivery items={failed.map((m) => ({ id: m.id, phone: maskPhone(m.phone), code: m.templateCode, error: m.error, at: fmtWhen(m.createdAt), preview: maskCodes(m.body, m.templateCode).split("\n")[0] }))} />
          <NotificationList items={alerts} />
          <DemoReset />
        </div>
      </div>
    </div>
  );
}
