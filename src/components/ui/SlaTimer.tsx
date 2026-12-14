"use client";
import { useEffect, useState } from "react";
import { cn } from "./cn";

export type SlaState = "ok" | "warn" | "breach";

/** Blueprint rule: reminder at 75% of the SLA, escalation at 100%. */
export function slaState(startedAt: Date, dueAt: Date, now: Date = new Date()): SlaState {
  const total = dueAt.getTime() - startedAt.getTime();
  const used = now.getTime() - startedAt.getTime();
  if (used >= total) return "breach";
  if (total > 0 && used / total >= 0.75) return "warn";
  return "ok";
}

export function formatRemaining(ms: number): string {
  const abs = Math.abs(ms);
  const m = Math.floor(abs / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  const body = d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${mm}m` : `${mm} min`;
  return ms < 0 ? `Overdue ${body}` : `${body} left`;
}

/** Live SLA chip; re-renders every 30s. */
export function SlaTimer({ startedAt, dueAt, className }: { startedAt: string | Date; dueAt: string | Date; className?: string }) {
  const start = new Date(startedAt);
  const due = new Date(dueAt);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  const state = slaState(start, due, now);
  return (
    <span className={cn("sla", className)} data-sla={state} role="timer">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
      {formatRemaining(due.getTime() - now.getTime())}
    </span>
  );
}
