import { and, asc, eq, or } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { jobEvents, jobs } from "@/lib/db/schema";
import { requireStaff } from "@/lib/auth/session";
import { statusDef } from "@/lib/domain/statuses";
import { ScreenPlaceholder } from "@/components/shell/ScreenPlaceholder";
import { LiveRefresh } from "@/components/live/LiveRefresh";

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff(["advisor", "technician", "supervisor", "comms", "store_manager", "admin"]);
  const { id } = await params;
  const d = db();
  const job = await d.query.jobs.findFirst({
    where: and(eq(jobs.tenantId, staff.tenantId), or(eq(jobs.id, id), eq(jobs.number, id.toUpperCase()))),
  });
  if (!job) notFound();
  const events = await d.query.jobEvents.findMany({ where: eq(jobEvents.jobId, job.id), orderBy: asc(jobEvents.createdAt) });
  return (
    <div className="space-y-4">
      <LiveRefresh />
      <ScreenPlaceholder title={`Job ${job.number}`} purpose="Job screen: device, triage, findings, photos, quote, actions for my role, timeline." />
      <p>Status: <strong>{statusDef(job.status).label}</strong></p>
      <ol className="space-y-1 text-sm">
        {events.map((e) => (
          <li key={e.id}>{e.createdAt.toLocaleString("en-GB", { timeZone: "Asia/Dubai" })} · {e.type} {e.toStatus ?? ""} {e.note ?? ""}</li>
        ))}
      </ol>
    </div>
  );
}
