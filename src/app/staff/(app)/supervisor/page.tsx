import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { escalations } from "@/lib/db/schema";
import { boardJobs, myNotifications } from "@/lib/jobs/board";
import { CLIENT_GROUPS } from "@/lib/domain/statuses";
import { Card, CardHeader } from "@/components/ui";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { TagListener } from "@/components/staff/TagListener";
import { JobCard } from "@/components/staff/JobCard";
import { NotificationList } from "@/components/staff/Notifications";

export const metadata = { title: "Line manager" };

export default async function Page() {
  const s = await requireStaff(["supervisor", "store_manager", "admin"]);
  const all = await boardJobs(s.tenantId);
  const escs = all.length
    ? await db().query.escalations.findMany({ where: and(eq(escalations.state, "open"), inArray(escalations.jobId, all.map((j) => j.id))) })
    : [];
  const todo = [
    { title: "Decide: claim or quote", list: all.filter((j) => (j.status === "inspecting" && j.findings) || j.status === "warranty_rejected") },
    { title: "Brand asked for info", list: all.filter((j) => j.status === "brand_needs_info") },
    { title: "Quality check", list: all.filter((j) => j.status === "repair_done" || j.status === "quality_check") },
    { title: "Escalated by technician", list: all.filter((j) => escs.some((e) => e.jobId === j.id)) },
  ];
  const notes = await myNotifications(s.tenantId, s.userId, "supervisor", 10);
  const lanes = CLIENT_GROUPS.filter((g) => !["booked", "collected"].includes(g.code));
  return (
    <div className="flex flex-col gap-5">
      <LiveRefresh />
      <TagListener />
      <div className="flex items-center justify-between"><h1 className="h2">Approvals</h1><Link href="/staff/inbox" className="btn btn-secondary btn-sm">Shared inbox</Link></div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {todo.map((c) => (
          <Card key={c.title} flush>
            <CardHeader title={`${c.title} (${c.list.length})`} />
            <div className="flex flex-col gap-2 p-3">{c.list.length ? c.list.map((j) => <JobCard key={j.id} j={j} />) : <p className="body-sm muted">None.</p>}</div>
          </Card>
        ))}
      </div>
      <h2 className="h3">Workshop board</h2>
      <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${lanes.length}, minmax(180px, 1fr))`, overflowX: "auto" }}>
        {lanes.map((g) => {
          const list = all.filter((j) => j.group === g.code);
          return (
            <div key={g.code} className="lane">
              <div className="lane-hd"><span className="eyebrow">{g.label}</span><span className="body-sm subtle">{list.length}</span></div>
              {list.map((j) => <JobCard key={j.id} j={j} />)}
            </div>
          );
        })}
      </div>
      <NotificationList items={notes} />
    </div>
  );
}
