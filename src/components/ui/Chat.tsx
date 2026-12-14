import type { ReactNode } from "react";
import { cn } from "./cn";

export type ChatKind = "in" | "out" | "sys" | "note";

/** Shared-inbox bubble. `note` = internal note visible to staff only. */
export function ChatBubble({ kind, children, meta }: { kind: ChatKind; children: ReactNode; meta?: ReactNode }) {
  return (
    <div className={cn("bubble", `bubble-${kind}`)}>
      {children}
      {meta && <div className="mt-1 text-[11px] opacity-70">{meta}</div>}
    </div>
  );
}

/** WhatsApp-style preview of an outbound template (sent-messages panel, demo backup). */
export function WaMessage({ children, time, code, out }: { children: ReactNode; time: string; code?: string; out?: boolean }) {
  return (
    <div className={cn("wa-msg", out && "out")}>
      {children}
      <span className="wa-time">{time}{code ? ` · ${code}` : ""}</span>
    </div>
  );
}

/** WhatsApp text: keeps line breaks and turns **bold** / *bold* into <strong>, like WhatsApp does. */
export function WaText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g);
  return (
    <span style={{ whiteSpace: "pre-line" }}>
      {parts.map((p, i) => {
        const m = p.match(/^\*\*([^*\n]+)\*\*$/) ?? p.match(/^\*([^*\n]+)\*$/);
        return m ? <strong key={i}>{m[1]}</strong> : p;
      })}
    </span>
  );
}
