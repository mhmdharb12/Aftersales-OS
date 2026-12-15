import Link from "next/link";
import { Card, CardHeader } from "@/components/ui";
import { fmtWhen } from "@/lib/time";
import { alertLabel, alertTone } from "@/lib/domain/alerts";

type N = { id: string; title: string; body: string | null; jobId: string | null; kind: string; createdAt: Date };

export function NotificationList({ items, title = "Alerts" }: { items: N[]; title?: string }) {
  return (
    <Card flush>
      <CardHeader title={`${title} (${items.length})`} />
      <div className="list">
        {items.length === 0 && <p className="row body-sm muted">All clear.</p>}
        {items.map((n) => (
          <Link key={n.id} href={n.jobId ? `/staff/jobs/${n.jobId}` : "#"} className="row flex-col" style={{ textDecoration: "none", color: "inherit", alignItems: "stretch", gap: 4 }}>
            <span className="flex items-center justify-between gap-2">
              <span className="pill pill-plain" data-tone={alertTone(n.kind)} style={{ height: 22 }}>{alertLabel(n.kind)}</span>
              <span className="tl-time">{fmtWhen(n.createdAt)}</span>
            </span>
            <span className="body-sm" style={{ overflowWrap: "anywhere" }}>{n.title}{n.body ? <span className="subtle"> · {n.body}</span> : null}</span>
          </Link>
        ))}
      </div>
    </Card>
  );
}
