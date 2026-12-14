import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { claims, escalations } from "@/lib/db/schema";
import { boardJobs, myNotifications, type BoardJob } from "@/lib/jobs/board";
import { CLIENT_GROUPS } from "@/lib/domain/statuses";
import { SlaTimer } from "@/components/ui";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { TagListener } from "@/components/staff/TagListener";
import { JobCard } from "@/components/staff/JobCard";
import { NotificationList } from "@/components/staff/Notifications";

export const metadata = { title: "Board" };

/** Canvas S1: "Needs you" decisions on the left, the workshop lanes on the right. */
export default async function Page() {
  const s = await requireStaff(["supervisor", "store_manager", "admin"]);
  const all = await boardJobs(s.tenantId);
  const escs = all.length
    ? await db().query.escalations.findMany({ where: and(eq(escalations.state, "open"), inArray(escalations.jobId, all.map((j) => j.id))) })
    : [];
  // Brand questions stay open after the job is collected (the claim comes after the repair).
  const asking = await db().query.claims.findMany({ where: eq(claims.state, "needs_info") });
  const withClosed = asking.length ? await boardJobs(s.tenantId, { includeClosed: true }) : [];
  const needs: { kind: string; tone?: "danger"; j: BoardJob; text: string }[] = [
    ...all.filter((j) => j.status === "inspected").map((j) => ({ kind: j.triagePath === "B" ? "Decide: covered or quote" : "Approve the quote", j, text: j.findings ?? "" })),
    ...asking.flatMap((c) => withClosed.filter((j) => j.id === c.jobId).map((j) => ({ kind: "Brand asked about the claim", j, text: c.reason ?? "" }))),
    ...all.filter((j) => j.status === "repair_done" || j.status === "quality_check").map((j) => ({ kind: "Run QA", j, text: "Repair done · tap the tag to start" })),
    ...all.filter((j) => escs.some((e) => e.jobId === j.id)).map((j) => ({ kind: "Technician question", tone: "danger" as const, j, text: escs.find((e) => e.jobId === j.id)?.note ?? "" })),
  ];
  const notes = await myNotifications(s.tenantId, s.userId, "supervisor", 8);
  const lanes = CLIENT_GROUPS.filter((g) => !["booked", "collected"].includes(g.code));
  return (
    <div className="grid items-start gap-4 md:grid-cols-[300px_minmax(0,1fr)] lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-5">
      <LiveRefresh />
      <TagListener />
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between"><h1 className="h3">Needs you · {needs.length}</h1><span className="body-sm subtle">Oldest first</span></div>
        {needs.length === 0 && <p className="card body-sm muted">Nothing waiting on you.</p>}
        {needs.map(({ kind, tone, j, text }, i) => {
          const t = j.timers[0];
          return (
            <Link key={`${j.id}-${i}`} href={`/staff/jobs/${j.id}`} className="card flex flex-col gap-1.5" style={{ textDecoration: "none", padding: 16, borderColor: tone === "danger" ? "#e9b6b2" : i === 0 ? "var(--ink)" : undefined, borderWidth: i === 0 && !tone ? 2 : 1 }}>
              <div className="flex items-center justify-between gap-2">
                <span className="eyebrow" style={{ color: tone === "danger" ? "var(--danger)" : undefined }}>{kind}</span>
                {t && <SlaTimer startedAt={t.startedAt} dueAt={t.dueAt} />}
              </div>
              <div className="font-semibold"><span className="num">{j.number}</span> · {j.brandName} {j.productName}</div>
              {text && <div className="body-sm muted line-clamp-2">{text}</div>}
            </Link>
          );
        })}
        <NotificationList items={notes} />
      </section>
      <section className="min-w-0">
        <div className="flex gap-3 overflow-x-auto pb-2" style={{ scrollSnapType: "x mandatory" }}>
          {lanes.map((g) => {
            const list = all.filter((j) => j.group === g.code);
            return (
              <div key={g.code} className="lane" style={{ flex: "0 0 190px", scrollSnapAlign: "start" }}>
                <div className="lane-hd"><span className="eyebrow">{g.label}</span><span className="body-sm subtle">{list.length}</span></div>
                {list.map((j) => <JobCard key={j.id} j={j} />)}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
