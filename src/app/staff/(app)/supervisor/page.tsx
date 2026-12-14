import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { escalations } from "@/lib/db/schema";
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
  const needs: { kind: string; tone?: "danger"; j: BoardJob; text: string }[] = [
    ...all.filter((j) => (j.status === "inspecting" && j.findings) || j.status === "warranty_rejected").map((j) => ({ kind: j.status === "warranty_rejected" ? "Brand rejected: quote it" : "Decide: claim or quote", j, text: j.findings ?? "" })),
    ...all.filter((j) => j.status === "brand_needs_info").map((j) => ({ kind: "Brand asked for info", j, text: "" })),
    ...all.filter((j) => j.status === "repair_done" || j.status === "quality_check").map((j) => ({ kind: "Run QA", j, text: "Repair done · tap the tag to start" })),
    ...all.filter((j) => escs.some((e) => e.jobId === j.id)).map((j) => ({ kind: "Escalation", tone: "danger" as const, j, text: escs.find((e) => e.jobId === j.id)?.note ?? "" })),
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
