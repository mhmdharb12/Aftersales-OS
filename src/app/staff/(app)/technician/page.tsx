import { requireStaff } from "@/lib/auth/session";
import { boardJobs, myNotifications, type BoardJob } from "@/lib/jobs/board";
import { ScanPrompt } from "@/components/ui";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { TagListener } from "@/components/staff/TagListener";
import { JobRow } from "@/components/staff/JobCard";
import { NotificationList } from "@/components/staff/Notifications";

export const metadata = { title: "Workshop" };

const due = (j: BoardJob) => Math.min(...j.timers.map((t) => t.dueAt.getTime()), Number.MAX_SAFE_INTEGER);
/** Quick fixes (client waiting on site) first, then by SLA. */
const order = (a: BoardJob, b: BoardJob) => Number(!!b.quickFix) - Number(!!a.quickFix) || due(a) - due(b);

/** Canvas T1: tap a tag, then my jobs sorted by SLA. Phone first; side by side on tablets. */
export default async function Page() {
  const s = await requireStaff(["technician", "supervisor", "store_manager", "admin"]);
  const all = await boardJobs(s.tenantId);
  const mine = (j: BoardJob) => !j.technicianId || j.technicianId === s.userId;
  // Why a job is ready to repair, so "paid" is obvious at a glance (3.9).
  const READY: Record<string, string> = { paid: "Paid · start repair", warranty_approved: "Covered · free repair", awaiting_parts: "Waiting for a part" };
  const groups: { title: string; hint: string | ((j: BoardJob) => string); list: BoardJob[] }[] = [
    { title: "Fix after QA", hint: "failed QA · fix and send back", list: all.filter((j) => j.status === "qa_failed" && mine(j)) },
    { title: "In my hands", hint: "continue", list: all.filter((j) => ["inspecting", "repairing"].includes(j.status) && j.technicianId === s.userId) },
    { title: "Ready to repair", hint: (j: BoardJob) => READY[j.status] ?? "start repair", list: all.filter((j) => ["paid", "warranty_approved", "awaiting_parts"].includes(j.status) && mine(j)) },
    { title: "To inspect", hint: "inspect", list: all.filter((j) => ["checked_in", "triage", "on_hold"].includes(j.status)) },
    { title: "With the line manager", hint: "waiting for decision", list: all.filter((j) => j.status === "inspected" && j.technicianId === s.userId) },
  ].map((g) => ({ ...g, list: g.list.sort(order) }));
  const count = groups.reduce((n, g) => n + g.list.length, 0);
  const notes = await myNotifications(s.tenantId, s.userId, s.role, 6);
  return (
    <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-5">
      <LiveRefresh />
      <TagListener />
      <div className="flex flex-col gap-4">
        <ScanPrompt title="Hold the phone to a tag" hint="The job opens by itself. No typing." className="py-8" />
        <div className="hidden md:block"><NotificationList items={notes} title="For you" /></div>
      </div>
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between"><h1 className="h3">My jobs · {count}</h1><span className="body-sm subtle">Client waiting first, then SLA</span></div>
        {groups.filter((g) => g.list.length).map((g) => (
          <div key={g.title} className="card card-flush">
            <div className="card-hd" style={{ padding: "10px 16px" }}><span className="eyebrow">{g.title}</span><span className="body-sm subtle">{g.list.length}</span></div>
            <div className="list">{g.list.map((j) => <JobRow key={j.id} j={j} hint={typeof g.hint === "function" ? g.hint(j) : g.hint} />)}</div>
          </div>
        ))}
        {count === 0 && <p className="card body-sm muted">No jobs for you right now. New jobs appear here as the desk checks them in.</p>}
        <div className="md:hidden"><NotificationList items={notes} title="For you" /></div>
      </section>
    </div>
  );
}
