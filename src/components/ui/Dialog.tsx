"use client";
import Link from "next/link";
import { Icon } from "./Icon";

export type Done = {
  title: string; text?: string; go: { label: string; href: string }; stay?: string; alt?: { label: string; href: string };
  /** Main next step done right here (e.g. "Start repairing"); the go link becomes the second choice. */
  action?: { label: string; run: () => void; pending?: boolean };
};

/** Pop-up after a hand-off ("Sent to the line manager", "Job created"): says what happened and where to go next. */
export function DoneDialog({ done, onClose }: { done: Done | null; onClose: () => void }) {
  if (!done) return null;
  return (
    <div className="dialog-backdrop" role="dialog" aria-modal="true" aria-labelledby="done-title" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <span className="dialog-tick"><Icon name="check" size={28} /></span>
        <div id="done-title" className="h3">{done.title}</div>
        {done.text && <p className="body-sm muted">{done.text}</p>}
        <div className="grid w-full gap-2">
          {done.action && <button type="button" className="btn btn-primary btn-lg btn-block" disabled={done.action.pending} onClick={done.action.run}>{done.action.label}</button>}
          <Link href={done.go.href} className={`btn ${done.action ? "btn-secondary" : "btn-primary"} btn-lg btn-block`}>{done.go.label}</Link>
          {done.action ? null : done.alt
            ? <Link href={done.alt.href} className="btn btn-secondary btn-lg btn-block">{done.alt.label}</Link>
            : <button type="button" className="btn btn-secondary btn-lg btn-block" onClick={onClose}>{done.stay ?? "Stay on this job"}</button>}
        </div>
      </div>
    </div>
  );
}
