import type { ReactNode } from "react";
import { cn } from "./cn";

export function Stat({ label, value, sub, tone, className }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: "danger"; className?: string }) {
  return (
    <div className={cn("card stat", className)} style={tone === "danger" ? { borderColor: "#e9b6b2" } : undefined}>
      <span className="stat-l" style={tone === "danger" ? { color: "var(--danger)" } : undefined}>{label}</span>
      <span className="stat-v" style={tone === "danger" ? { color: "var(--danger)" } : undefined}>{value}</span>
      {sub && <span className="body-sm subtle">{sub}</span>}
    </div>
  );
}
