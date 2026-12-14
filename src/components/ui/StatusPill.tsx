import type { ReactNode } from "react";
import { CLIENT_GROUPS, statusDef, type ClientGroup, type StatusCode } from "@/lib/domain/statuses";
import { cn } from "./cn";

export type { ClientGroup };
export type Tone = "success" | "warning" | "danger" | "info" | "accent" | "neutral";

export const CLIENT_GROUP_LABEL = Object.fromEntries(CLIENT_GROUPS.map((g) => [g.code, g.label])) as Record<ClientGroup, string>;

type Props = { children?: ReactNode; className?: string; dot?: boolean } & (
  | { status: StatusCode; group?: never; tone?: never }
  | { group: ClientGroup; status?: never; tone?: never }
  | { tone: Tone; status?: never; group?: never }
);

/**
 * Status pill.
 * - `status`: internal status code; colour from its client group, label = staff label.
 * - `group`: one of the 7 client groups (client pages show only these).
 * - `tone`: semantic pill (success, warning, danger, info, accent, neutral).
 */
export function StatusPill({ status, group, tone, children, dot = true, className }: Props) {
  const def = status ? statusDef(status) : undefined;
  const g = def?.group ?? group;
  return (
    <span className={cn("pill", !dot && "pill-plain", className)} data-g={g} data-tone={tone && tone !== "neutral" ? tone : undefined}>
      {children ?? def?.label ?? (g ? CLIENT_GROUP_LABEL[g] : null)}
    </span>
  );
}
