import { cn } from "./cn";

/** Queue token, e.g. TS001 (time slot, accent) or WI001 (walk-in, outline). */
export function TokenBadge({ token, size = "md", className }: { token: string; size?: "md" | "xl"; className?: string }) {
  const kind = token.toUpperCase().startsWith("TS") ? "ts" : "wi";
  return (
    <span className={cn("token", size === "xl" && "token-xl", "num", className)} data-kind={kind} aria-label={`Token ${token}`}>
      {token}
    </span>
  );
}
