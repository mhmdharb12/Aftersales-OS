"use client";
import { Button, Card, CardHeader } from "@/components/ui";
import { useAct } from "@/components/staff/useAct";
import { retryMessage } from "./actions";

export type Failed = { id: string; phone: string; code: string | null; error: string | null; at: string; preview: string };

/** WhatsApp messages that didn't go out in the last 2 days, with the reason, and a retry. */
export function Delivery({ items }: { items: Failed[] }) {
  const { act, pending, error } = useAct();
  if (!items.length) return null;
  return (
    <Card flush>
      <CardHeader title={`WhatsApp not delivered (${items.length})`} />
      <div className="list">
        {items.map((m) => (
          <div key={m.id} className="row" style={{ alignItems: "flex-start" }}>
            <div className="row-main min-w-0">
              <div className="body-sm font-semibold">{m.code ?? "Reply"} · {m.phone} · {m.at}</div>
              <div className="body-sm muted truncate">{m.preview}</div>
              <div className="body-sm" style={{ color: "var(--danger)", overflowWrap: "anywhere" }}>{m.error ?? "No reason given"}</div>
            </div>
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => act(() => retryMessage(m.id), undefined, "success")}>Retry</Button>
          </div>
        ))}
      </div>
      {error && <p className="body-sm m-3" style={{ color: "var(--danger)" }}>{error}</p>}
    </Card>
  );
}
