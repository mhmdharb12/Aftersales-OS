import Link from "next/link";
import { SlaTimer, StatusPill } from "@/components/ui";
import type { BoardJob } from "@/lib/jobs/board";

export function JobCard({ j, showStatus = true }: { j: BoardJob; showStatus?: boolean }) {
  const t = j.timers[0];
  return (
    <Link href={`/staff/jobs/${j.id}`} className={`jobcard ${j.overdue ? "alert" : ""}`} style={{ textDecoration: "none", color: "inherit" }}>
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <b className="num">{j.number}</b>
        {t && <SlaTimer startedAt={t.startedAt} dueAt={t.dueAt} />}
      </div>
      <div className="body-sm line-clamp-2">{j.brandName} {j.productName}</div>
      {j.clientName && <div className="body-sm subtle truncate">{j.clientName}</div>}
      {(showStatus || (j.quickFix && !["ready", "collected"].includes(j.status))) && (
        <div className="flex flex-wrap gap-1.5">
          {showStatus && <StatusPill status={j.status} />}
          {j.quickFix && !["ready", "collected"].includes(j.status) && <StatusPill tone="warning" dot={false}>Client waiting</StatusPill>}
        </div>
      )}
    </Link>
  );
}

/** One line in a phone-first job list (canvas T1): number, status, product, SLA. */
export function JobRow({ j, hint }: { j: BoardJob; hint?: string }) {
  const t = j.timers[0];
  return (
    <Link href={`/staff/jobs/${j.id}`} className="row" style={{ textDecoration: "none", alignItems: "flex-start", boxShadow: j.overdue ? "inset 3px 0 0 var(--danger)" : undefined }}>
      <div className="row-main flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <b className="num">{j.number}</b><StatusPill status={j.status} />
          {j.quickFix && !["ready", "collected", "quote_declined", "not_repairable"].includes(j.status) && <StatusPill tone="warning">Client waiting</StatusPill>}
        </div>
        <div className="body-sm muted">{j.brandName} {j.productName}{hint ? ` · ${hint}` : ""}</div>
      </div>
      {t && <SlaTimer startedAt={t.startedAt} dueAt={t.dueAt} />}
    </Link>
  );
}
