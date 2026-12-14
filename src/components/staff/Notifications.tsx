import Link from "next/link";
import { Card, CardHeader } from "@/components/ui";
import { fmtWhen } from "@/lib/time";

type N = { id: string; title: string; body: string | null; jobId: string | null; kind: string; createdAt: Date };

export function NotificationList({ items, title = "Alerts" }: { items: N[]; title?: string }) {
  return (
    <Card flush>
      <CardHeader title={`${title} (${items.length})`} />
      <div className="list">
        {items.length === 0 && <p className="row body-sm muted">All clear.</p>}
        {items.map((n) => (
          <Link key={n.id} href={n.jobId ? `/staff/jobs/${n.jobId}` : "#"} className="row" style={{ textDecoration: "none", color: "inherit", minHeight: 48 }}>
            <span className="pill pill-plain" data-tone={n.kind.includes("escalation") || n.kind === "low_score" ? "danger" : n.kind.includes("reminder") ? "warning" : "info"} style={{ height: 22 }}>
              {n.kind.replace(/_/g, " ")}
            </span>
            <span className="row-main body-sm">{n.title}{n.body ? <span className="subtle"> · {n.body}</span> : null}</span>
            <span className="tl-time">{fmtWhen(n.createdAt)}</span>
          </Link>
        ))}
      </div>
    </Card>
  );
}
