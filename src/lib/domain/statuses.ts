// Job statuses from the system blueprint. Codes are stable identifiers stored in the DB;
// labels are English defaults (Arabic comes from i18n later).

export const CLIENT_GROUPS = [
  { code: "booked", label: "Booked" },
  { code: "received", label: "Received" },
  { code: "inspecting", label: "Inspecting" },
  { code: "approval_payment", label: "Approval and payment" },
  { code: "repairing", label: "Repairing" },
  { code: "ready", label: "Ready" },
  { code: "collected", label: "Collected" },
] as const;
export type ClientGroup = (typeof CLIENT_GROUPS)[number]["code"];

type Actor = "client" | "advisor" | "technician" | "supervisor" | "brand" | "system";

export interface StatusDef {
  n: number;
  code: string;
  label: string;
  group: ClientGroup;
  setBy: Actor[];
  /** WhatsApp template codes sent when entering this status. */
  messages: string[];
  /** Shown on the client tracking timeline. */
  clientVisible: boolean;
}

export const STATUSES = [
  { n: 1, code: "booked", label: "Booked", group: "booked", setBy: ["client"], messages: ["M01"], clientVisible: true },
  { n: 2, code: "in_queue", label: "In queue", group: "received", setBy: ["client"], messages: ["M03"], clientVisible: true },
  { n: 3, code: "checked_in", label: "Checked in", group: "received", setBy: ["advisor"], messages: ["M04"], clientVisible: true },
  { n: 4, code: "triage", label: "Triage", group: "received", setBy: ["advisor"], messages: [], clientVisible: false },
  { n: 5, code: "inspecting", label: "Inspecting", group: "inspecting", setBy: ["technician"], messages: ["M05"], clientVisible: true },
  { n: 5.5, code: "inspected", label: "Inspection done", group: "inspecting", setBy: ["technician"], messages: ["M25"], clientVisible: true },
  { n: 6, code: "claim_sent", label: "Warranty claim sent", group: "inspecting", setBy: ["supervisor"], messages: ["M06"], clientVisible: true },
  { n: 7, code: "brand_needs_info", label: "Brand needs info", group: "inspecting", setBy: ["brand"], messages: [], clientVisible: false },
  { n: 8, code: "warranty_approved", label: "Covered by warranty", group: "repairing", setBy: ["brand"], messages: ["M07"], clientVisible: true },
  { n: 9, code: "warranty_rejected", label: "Warranty rejected", group: "approval_payment", setBy: ["brand"], messages: ["M08"], clientVisible: true },
  { n: 10, code: "quote_sent", label: "Quote sent", group: "approval_payment", setBy: ["supervisor"], messages: ["M09"], clientVisible: true },
  { n: 11, code: "quote_approved", label: "Quote approved, awaiting payment", group: "approval_payment", setBy: ["client"], messages: ["M11"], clientVisible: true },
  { n: 12, code: "quote_declined", label: "Quote declined", group: "ready", setBy: ["client"], messages: ["M12"], clientVisible: true },
  { n: 13, code: "paid", label: "Paid", group: "repairing", setBy: ["client", "advisor"], messages: ["M20"], clientVisible: true },
  { n: 14, code: "awaiting_parts", label: "Awaiting parts", group: "repairing", setBy: ["technician", "supervisor"], messages: ["M13"], clientVisible: true },
  { n: 15, code: "repairing", label: "Repairing", group: "repairing", setBy: ["technician", "advisor"], messages: ["M15"], clientVisible: true },
  { n: 16, code: "repair_done", label: "Repair done", group: "repairing", setBy: ["technician"], messages: ["M16"], clientVisible: true },
  { n: 17, code: "quality_check", label: "Quality check", group: "repairing", setBy: ["supervisor"], messages: ["M17"], clientVisible: true },
  { n: 18, code: "qa_failed", label: "QA failed, back to repair", group: "repairing", setBy: ["supervisor"], messages: [], clientVisible: false },
  { n: 19, code: "ready", label: "Ready for collection", group: "ready", setBy: ["system"], messages: ["M18"], clientVisible: true },
  { n: 20, code: "collected", label: "Collected", group: "collected", setBy: ["advisor"], messages: ["M22"], clientVisible: true },
] as const satisfies readonly StatusDef[];

/** Side statuses that can apply to any open job. */
export const SIDE_STATUSES = [
  { code: "on_hold", label: "On hold", group: "received", messages: [] },
  { code: "not_repairable", label: "Not repairable", group: "ready", messages: ["M24"] },
  { code: "cancelled", label: "Cancelled", group: "collected", messages: [] },
] as const;

export type StatusCode = (typeof STATUSES)[number]["code"] | (typeof SIDE_STATUSES)[number]["code"];
export const STATUS_CODES = [...STATUSES.map((s) => s.code), ...SIDE_STATUSES.map((s) => s.code)] as [
  StatusCode,
  ...StatusCode[],
];

const byCode = new Map<string, { code: string; label: string; group: ClientGroup; clientVisible?: boolean }>(
  [...STATUSES, ...SIDE_STATUSES].map((s) => [s.code, s]),
);
export const statusDef = (code: StatusCode) => byCode.get(code)!;
export const clientGroupOf = (code: StatusCode): ClientGroup => byCode.get(code)!.group;

/** Triage paths decided at the desk. */
export const TRIAGE_PATHS = {
  A: "Covered quick fix (free, on the spot)",
  B: "Under warranty (line manager confirms cover; brand claim after the repair)",
  C: "Paid flow (quote, approve, pay, repair)",
} as const;
export type TriagePath = keyof typeof TRIAGE_PATHS;
