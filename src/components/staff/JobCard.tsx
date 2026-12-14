import Link from "next/link";
import { SlaTimer, StatusPill } from "@/components/ui";
import type { BoardJob } from "@/lib/jobs/board";

export function JobCard({ j, showStatus = true }: { j: BoardJob; showStatus?: boolean }) {
  const t = j.timers[0];
  return (
    <Link href={`/staff/jobs/${j.id}`} className={`jobcard ${j.overdue ? "alert" : ""}`} style={{ textDecoration: "none", color: "inherit" }}>
      <div className="flex items-center justify-between gap-2">
        <b className="num">{j.number}</b>
        {t && <SlaTimer startedAt={t.startedAt} dueAt={t.dueAt} />}
      </div>
      <div className="body-sm">{j.brandName} {j.productName}</div>
      <div className="flex items-center justify-between gap-2">
        <span className="body-sm subtle">{j.clientName}</span>
        {showStatus && <StatusPill status={j.status} />}
      </div>
    </Link>
  );
}
