/** Plain names for what an SLA timer is waiting on, shown next to countdowns and in alerts. */
export const WAITING_LABEL: Record<string, string> = {
  token_called: "Call the client",
  inspection_start: "Start inspection",
  supervisor_decision: "Line manager decision",
  brand_decision: "Brand decision",
  brand_info_request: "Brand info request",
  client_quote_approval: "Client approval",
  qa: "Quality check",
  collection: "Collection",
  client_reply: "Reply to client",
};
export const waitingLabel = (w: string) => WAITING_LABEL[w] ?? w.replace(/_/g, " ");
