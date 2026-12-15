/** Short names and colours for staff alert kinds (bell, board, workshop). */
const ALERT_LABEL: Record<string, string> = {
  escalation: "Question", answer: "Answer", decision: "Decide", qa: "Quality check", go: "Start repair", claim: "Claim",
  qa_failed: "QA failed", brand_decision: "Brand", paid: "Paid", low_score: "Low rating", sla_reminder: "Due soon", sla_escalation: "Overdue", new_job: "New job", not_repairable: "Not repairable",
};
export const alertLabel = (k: string) => ALERT_LABEL[k] ?? k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
export const alertTone = (k: string) => ["escalation", "low_score", "qa_failed", "sla_escalation", "not_repairable"].includes(k) ? "danger" : ["decision", "qa", "sla_reminder"].includes(k) ? "warning" : k === "answer" || k === "go" || k === "paid" ? "success" : "info";
