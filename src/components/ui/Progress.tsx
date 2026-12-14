import type { ReactNode } from "react";
import { cn } from "./cn";
import { CLIENT_GROUPS, type ClientGroup } from "@/lib/domain/statuses";
import { CLIENT_GROUP_LABEL } from "./StatusPill";

const ORDER: ClientGroup[] = CLIENT_GROUPS.map((g) => g.code);
/** Short labels that fit under a 7-step bar on a 390px phone. */
const SHORT: Record<ClientGroup, string> = { booked: "Booked", received: "Received", inspecting: "Inspect", approval_payment: "Approve", repairing: "Repair", ready: "Ready", collected: "Done" };

/** 7-step client progress bar used on the tracking page and the inbox side panel. */
export function GroupProgress({ current, labels = true }: { current: ClientGroup; labels?: boolean }) {
  const idx = ORDER.indexOf(current);
  return (
    <div aria-label={`Step ${idx + 1} of 7: ${CLIENT_GROUP_LABEL[current]}`}>
      <div className="steps">
        {ORDER.map((g, i) => (
          <i key={g} className={cn(i < idx && "done", i === idx && "now")} />
        ))}
      </div>
      {labels && (
        <div className="mt-2 grid grid-cols-7 gap-0.5 text-center text-[9px] text-ink-3">
          {ORDER.map((g, i) => (
            <span key={g} className={cn(i === idx && "font-bold text-accent")}>{SHORT[g]}</span>
          ))}
        </div>
      )}
    </div>
  );
}

export type TimelineItem = { id: string; title: ReactNode; detail?: ReactNode; time: string; state?: "done" | "now" | "todo" };

export function Timeline({ items }: { items: TimelineItem[] }) {
  return (
    <ol className="timeline m-0 list-none p-0">
      {items.map((it) => (
        <li key={it.id} className={cn("tl", it.state === "done" && "done", it.state === "now" && "now")}>
          <span className="tl-dot" aria-hidden="true" />
          <div>
            <div className="font-semibold">{it.title}</div>
            {it.detail && <div className="body-sm muted">{it.detail}</div>}
            <div className="tl-time">{it.time}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}
