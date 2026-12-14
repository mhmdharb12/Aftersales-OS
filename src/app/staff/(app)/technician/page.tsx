import { requireStaff } from "@/lib/auth/session";
import { boardJobs, myNotifications } from "@/lib/jobs/board";
import { Card, CardHeader, ScanPrompt } from "@/components/ui";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { TagListener } from "@/components/staff/TagListener";
import { JobCard } from "@/components/staff/JobCard";
import { NotificationList } from "@/components/staff/Notifications";

export const metadata = { title: "Technician" };

export default async function Page() {
  const s = await requireStaff(["technician", "supervisor", "store_manager", "admin"]);
  const all = await boardJobs(s.tenantId);
  const mine = (j: (typeof all)[number]) => !j.technicianId || j.technicianId === s.userId;
  const cols = [
    { title: "To inspect", list: all.filter((j) => ["checked_in", "triage"].includes(j.status) && j.triagePath !== "A" && !j.quickFix) },
    { title: "Ready to repair", list: all.filter((j) => ["paid", "warranty_approved", "qa_failed", "awaiting_parts"].includes(j.status) && mine(j)) },
    { title: "In my hands", list: all.filter((j) => ["inspecting", "repairing"].includes(j.status) && j.technicianId === s.userId) },
  ];
  const notes = await myNotifications(s.tenantId, s.userId, s.role, 8);
  return (
    <div className="flex flex-col gap-5">
      <LiveRefresh />
      <TagListener />
      <ScanPrompt title="Hold the phone to the tag" hint="The job opens by itself. No typing." />
      <div className="grid gap-4 md:grid-cols-3">
        {cols.map((c) => (
          <Card key={c.title} flush>
            <CardHeader title={`${c.title} (${c.list.length})`} />
            <div className="flex flex-col gap-2 p-3">
              {c.list.length === 0 ? <p className="body-sm muted">Nothing here.</p> : c.list.map((j) => <JobCard key={j.id} j={j} />)}
            </div>
          </Card>
        ))}
      </div>
      <NotificationList items={notes} title="For you" />
    </div>
  );
}
