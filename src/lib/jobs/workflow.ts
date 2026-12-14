import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "../db";
import { claims, escalations, feedback, jobs, messages, notifications, payments, quoteLines, quotes, tags } from "../db/schema";
import { issueOtp, verifyOtp } from "../auth/otp";
import { startTimer, stopTimers, isDemo } from "../sla/timers";
import { addJobEvent, sendJobMessage, transitionJob, type Actor } from "./transition";
import type { StatusCode } from "../domain/statuses";

type Staff = { userId: string; tenantId: string };
const staffActor = (s: Staff): Actor => ({ type: "staff", id: s.userId });

export class FlowError extends Error {}
function must(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new FlowError(msg);
}

async function job(jobId: string) {
  const j = await db().query.jobs.findFirst({ where: eq(jobs.id, jobId) });
  must(j, "Job not found");
  return j;
}
function expect(status: string, allowed: StatusCode[]): void {
  must(allowed.includes(status as StatusCode), "This step doesn't fit the job's current status. Refresh the page.");
}

export async function notify(n: { tenantId: string; role?: string; userId?: string; jobId?: string; kind: string; title: string; body?: string }) {
  await db().insert(notifications).values(n);
}

// ─── Technician ──────────────────────────────────────────────────────────────

export async function startInspection(s: Staff, jobId: string) {
  const j = await job(jobId);
  expect(j.status, ["checked_in", "triage", "on_hold"]);
  await transitionJob({ jobId, to: "inspecting", actor: staffActor(s), set: { technicianId: s.userId } });
  await stopTimers({ jobId, waitingOn: "inspection_start" });
}

export type Line = { kind: "part" | "labour" | "other"; description: string; qty: number; unitPrice: number };

/** Findings (and optional proposed quote lines) go to the line manager for a decision (scene 6 → 7/9). */
export async function submitFindings(s: Staff, jobId: string, findings: string, photoKeys: string[], lines: Line[]) {
  const j = await job(jobId);
  expect(j.status, ["inspecting", "warranty_rejected", "brand_needs_info"]);
  must(findings.trim(), "Write what you found.");
  await db().update(jobs).set({ findings: findings.trim(), findingsAt: new Date(), updatedAt: new Date() }).where(eq(jobs.id, jobId));
  await addJobEvent({ jobId, type: "note", actorType: "staff", actorId: s.userId, note: `Findings: ${findings.trim()}`, fileKeys: photoKeys });
  if (lines.length) await createQuote(s, jobId, lines, "pending_approval");
  await startTimer({ tenantId: s.tenantId, waitingOn: "supervisor_decision", jobId });
  await notify({ tenantId: s.tenantId, role: "supervisor", jobId, kind: "decision", title: `${j.number}: findings ready for your decision` });
}

export async function escalate(s: Staff, jobId: string, reason: "needs_approval" | "needs_part" | "unsure_diagnosis" | "other", note: string) {
  const j = await job(jobId);
  await db().insert(escalations).values({ jobId, raisedBy: s.userId, reason, note });
  await addJobEvent({ jobId, type: "escalation", actorType: "staff", actorId: s.userId, note: `Escalated (${reason.replace(/_/g, " ")}): ${note}` });
  await notify({ tenantId: s.tenantId, role: "supervisor", jobId, kind: "escalation", title: `${j.number} escalated: ${reason.replace(/_/g, " ")}`, body: note });
}

export async function resolveEscalation(s: Staff, escalationId: string, note: string) {
  const e = await db().query.escalations.findFirst({ where: eq(escalations.id, escalationId) });
  must(e, "Escalation not found");
  await db().update(escalations).set({ state: "resolved", resolvedBy: s.userId, resolvedAt: new Date(), note: e.note ? `${e.note}\n→ ${note}` : note }).where(eq(escalations.id, e.id));
  await addJobEvent({ jobId: e.jobId, type: "escalation", actorType: "staff", actorId: s.userId, note: `Escalation answered: ${note}` });
}

export async function awaitingParts(s: Staff, jobId: string, part: string, date: string) {
  const j = await job(jobId);
  expect(j.status, ["paid", "warranty_approved", "repairing", "qa_failed", "awaiting_parts"]);
  await transitionJob({ jobId, to: "awaiting_parts", actor: staffActor(s), note: `Waiting for ${part}, expected ${date}`, vars: { part, date }, set: { holdReason: part, expectedPartsDate: date } });
}

export async function startRepair(s: Staff, jobId: string) {
  const j = await job(jobId);
  expect(j.status, ["paid", "warranty_approved", "awaiting_parts", "qa_failed"]);
  await transitionJob({ jobId, to: "repairing", actor: staffActor(s), set: { technicianId: j.technicianId ?? s.userId }, silent: j.status === "qa_failed" });
}

export async function repairDone(s: Staff, jobId: string, note: string, photoKeys: string[]) {
  const j = await job(jobId);
  expect(j.status, ["repairing"]);
  if (photoKeys.length || note) await addJobEvent({ jobId, type: "photo", actorType: "staff", actorId: s.userId, note: note || "After-repair photos", fileKeys: photoKeys });
  await transitionJob({ jobId, to: "repair_done", actor: staffActor(s), note });
  await startTimer({ tenantId: s.tenantId, waitingOn: "qa", jobId });
  await notify({ tenantId: s.tenantId, role: "supervisor", jobId, kind: "qa", title: `${j.number}: repair done, ready for QA` });
}

// ─── Line manager ────────────────────────────────────────────────────────────

/** Warranty claim to the brand principal (scene 7). */
export async function sendClaim(s: Staff, jobId: string, note: string) {
  const j = await job(jobId);
  expect(j.status, ["inspecting", "checked_in", "triage"]);
  const d = db();
  const device = j.deviceId ? await d.query.devices.findFirst({ where: (x, { eq }) => eq(x.id, j.deviceId!) }) : null;
  must(device, "The job has no device record.");
  const brand = await d.query.brands.findFirst({ where: (b, { eq }) => eq(b.id, device.brandId) });
  const [claim] = await d.insert(claims).values({ jobId, brandId: device.brandId, sentBy: s.userId, findings: [j.findings, note].filter(Boolean).join("\n\n") }).returning();
  const t = await startTimer({ tenantId: s.tenantId, waitingOn: "brand_decision", jobId, claimId: claim.id });
  await d.update(claims).set({ slaDueAt: t.dueAt }).where(eq(claims.id, claim.id));
  await stopTimers({ jobId, waitingOn: "supervisor_decision" });
  await transitionJob({ jobId, to: "claim_sent", actor: staffActor(s), note, vars: { sla: Math.max(1, Math.round((brand?.claimSlaHours ?? 16) / 8)) }, set: { supervisorId: s.userId } });
  await notify({ tenantId: s.tenantId, role: "brand", jobId, kind: "claim", title: `New warranty claim ${j.number}` });
}

export async function replyToBrand(s: Staff, jobId: string, note: string) {
  const j = await job(jobId);
  expect(j.status, ["brand_needs_info"]);
  const claim = await latestClaim(jobId);
  must(claim, "No claim on this job.");
  await db().update(claims).set({ state: "sent", findings: `${claim.findings ?? ""}\n\nMore info: ${note}` }).where(eq(claims.id, claim.id));
  await stopTimers({ jobId, waitingOn: "brand_info_request" });
  await startTimer({ tenantId: s.tenantId, waitingOn: "brand_decision", jobId, claimId: claim.id });
  await transitionJob({ jobId, to: "claim_sent", actor: staffActor(s), note: `Info sent to brand: ${note}`, silent: true });
}

export const latestClaim = (jobId: string) => db().query.claims.findFirst({ where: eq(claims.jobId, jobId), orderBy: desc(claims.createdAt) });
export const latestQuote = (jobId: string) => db().query.quotes.findFirst({ where: eq(quotes.jobId, jobId), orderBy: desc(quotes.createdAt) });
export const quoteLinesOf = (quoteId: string) => db().query.quoteLines.findMany({ where: eq(quoteLines.quoteId, quoteId), orderBy: asc(quoteLines.position) });

export async function createQuote(s: Staff, jobId: string, lines: Line[], state: "draft" | "pending_approval" = "draft") {
  const d = db();
  const clean = lines.filter((l) => l.description.trim() && l.unitPrice >= 0);
  must(clean.length, "Add at least one line with a price.");
  // Replace any unsent quote on the job.
  const open = await d.query.quotes.findMany({ where: and(eq(quotes.jobId, jobId), inArray(quotes.state, ["draft", "pending_approval"])) });
  for (const q of open) await d.batch([d.delete(quoteLines).where(eq(quoteLines.quoteId, q.id)), d.delete(quotes).where(eq(quotes.id, q.id))]);
  const [q] = await d.insert(quotes).values({ jobId, state, createdBy: s.userId }).returning();
  await d.insert(quoteLines).values(clean.map((l, i) => ({ quoteId: q.id, kind: l.kind, description: l.description.trim(), qty: l.qty || 1, unitPrice: l.unitPrice, position: i })));
  return q;
}

const total = (ls: { qty: number; unitPrice: number }[]) => ls.reduce((a, l) => a + l.qty * l.unitPrice, 0);
export const money = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** Line manager approves the quote and it goes to the client (scene 9, M09). */
export async function approveAndSendQuote(s: Staff, jobId: string, lines: Line[], note?: string) {
  const j = await job(jobId);
  expect(j.status, ["inspecting", "warranty_rejected", "checked_in", "triage", "quote_sent"]);
  const q = await createQuote(s, jobId, lines);
  const ls = await quoteLinesOf(q.id);
  await db().update(quotes).set({ state: "sent", approvedBy: s.userId, sentAt: new Date() }).where(eq(quotes.id, q.id));
  await stopTimers({ jobId, waitingOn: "supervisor_decision" });
  await transitionJob({ jobId, to: "quote_sent", actor: staffActor(s), note, vars: { total: money(total(ls)) }, set: { supervisorId: s.userId } });
  await startTimer({ tenantId: s.tenantId, waitingOn: "client_quote_approval", jobId });
}

export async function qaPass(s: Staff, jobId: string, checklist: string[]) {
  const j = await job(jobId);
  expect(j.status, ["repair_done", "quality_check"]);
  await stopTimers({ jobId, waitingOn: "qa" });
  await transitionJob({ jobId, to: "quality_check", actor: staffActor(s), note: `QA passed: ${checklist.join(", ")}` });
  await transitionJob({ jobId, to: "ready", actor: { type: "system" } });
  await startTimer({ tenantId: s.tenantId, waitingOn: "collection", jobId });
}

export async function qaFail(s: Staff, jobId: string, note: string) {
  const j = await job(jobId);
  expect(j.status, ["repair_done", "quality_check"]);
  must(note.trim(), "Say what failed.");
  await stopTimers({ jobId, waitingOn: "qa" });
  await transitionJob({ jobId, to: "qa_failed", actor: staffActor(s), note });
  if (j.technicianId) await notify({ tenantId: s.tenantId, userId: j.technicianId, jobId, kind: "qa_failed", title: `${j.number} failed QA`, body: note });
}

export async function notRepairable(s: Staff, jobId: string, reason: string) {
  await job(jobId);
  must(reason.trim(), "Give the reason.");
  await stopTimers({ jobId });
  await transitionJob({ jobId, to: "not_repairable", actor: staffActor(s), note: reason, vars: { reason } });
  await startTimer({ tenantId: s.tenantId, waitingOn: "collection", jobId });
}

// ─── Brand principal ─────────────────────────────────────────────────────────

export async function brandDecision(s: Staff & { brandId: string | null }, claimId: string, decision: "approve" | "reject" | "info", text: string) {
  const d = db();
  const claim = await d.query.claims.findFirst({ where: eq(claims.id, claimId) });
  must(claim, "Claim not found");
  must(!s.brandId || s.brandId === claim.brandId, "This claim belongs to another brand.");
  must(claim.state === "sent", "This claim was already answered.");
  const actor: Actor = { type: "brand", id: s.userId };
  await stopTimers({ jobId: claim.jobId, waitingOn: "brand_decision" });
  if (decision === "approve") {
    await d.update(claims).set({ state: "approved", decidedBy: s.userId, decidedAt: new Date(), reason: text || null }).where(eq(claims.id, claim.id));
    await transitionJob({ jobId: claim.jobId, to: "warranty_approved", actor, note: text || "Approved" });
  } else if (decision === "reject") {
    must(text.trim(), "Give the reason; the client sees it.");
    await d.update(claims).set({ state: "rejected", decidedBy: s.userId, decidedAt: new Date(), reason: text }).where(eq(claims.id, claim.id));
    await transitionJob({ jobId: claim.jobId, to: "warranty_rejected", actor, note: text, vars: { reason: text } });
    await startTimer({ tenantId: s.tenantId, waitingOn: "supervisor_decision", jobId: claim.jobId });
  } else {
    must(text.trim(), "Write your question.");
    await d.update(claims).set({ state: "needs_info", reason: text }).where(eq(claims.id, claim.id));
    await transitionJob({ jobId: claim.jobId, to: "brand_needs_info", actor, note: text });
    await startTimer({ tenantId: s.tenantId, waitingOn: "brand_info_request", jobId: claim.jobId });
  }
  const j = await job(claim.jobId);
  await notify({ tenantId: s.tenantId, role: "supervisor", jobId: j.id, kind: "brand_decision", title: `${j.number}: brand ${decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "asked for info"}`, body: text });
}

// ─── Client ──────────────────────────────────────────────────────────────────

/** Client ticks lines, signs and submits (scene 11). No lines accepted = decline. */
export async function answerQuote(clientId: string, quoteId: string, acceptedIds: string[], signatureKey: string | null, ip: string | null) {
  const d = db();
  const q = await d.query.quotes.findFirst({ where: eq(quotes.id, quoteId) });
  must(q && q.state === "sent", "This quote is no longer open.");
  const j = await job(q.jobId);
  must(j.clientId === clientId, "This quote belongs to another number.");
  const ls = await quoteLinesOf(q.id);
  const accepted = ls.filter((l) => acceptedIds.includes(l.id));
  if (accepted.length) must(signatureKey, "Please sign to approve.");
  for (const l of ls) await d.update(quoteLines).set({ accepted: acceptedIds.includes(l.id) }).where(eq(quoteLines.id, l.id));
  const sum = total(accepted);
  const state = accepted.length === 0 ? "declined" : accepted.length === ls.length ? "approved" : "partially_approved";
  await d.update(quotes).set({ state, respondedAt: new Date(), signatureKey, signerIp: ip, approvedTotal: sum }).where(eq(quotes.id, q.id));
  await stopTimers({ jobId: j.id, waitingOn: "client_quote_approval" });
  await cancelQueued(j.id, ["M10"]);
  if (!accepted.length) {
    await transitionJob({ jobId: j.id, to: "quote_declined", actor: { type: "client", id: clientId }, note: "Client declined the quote" });
    await startTimer({ tenantId: j.tenantId, waitingOn: "collection", jobId: j.id });
    return { state, total: 0 };
  }
  await transitionJob({
    jobId: j.id, to: "quote_approved", actor: { type: "client", id: clientId },
    note: `Approved ${accepted.map((l) => l.description).join(", ")} (${money(sum)} AED)`,
    vars: { items: accepted.map((l) => l.description.toLowerCase()).join(" and "), total: money(sum) },
  });
  return { state, total: sum };
}

/** Fake gateway or counter payment (scene 12). Repair unlocks once paid. */
export async function recordPayment(jobId: string, method: "link" | "counter", actor: Actor, ref?: string) {
  const d = db();
  const j = await job(jobId);
  expect(j.status, ["quote_approved"]);
  const q = await latestQuote(jobId);
  must(q?.approvedTotal, "Nothing to pay.");
  await d.insert(payments).values({ jobId, quoteId: q.id, amount: q.approvedTotal, method, providerRef: ref ?? null, state: "succeeded", paidAt: new Date() });
  await transitionJob({ jobId, to: "paid", actor, note: `${money(q.approvedTotal)} AED paid ${method === "link" ? "online" : "at the counter"}`, vars: { total: money(q.approvedTotal) } });
  if (j.technicianId) await notify({ tenantId: j.tenantId, userId: j.technicianId, jobId, kind: "paid", title: `${j.number} paid: start the repair` });
  else await notify({ tenantId: j.tenantId, role: "technician", jobId, kind: "paid", title: `${j.number} paid: ready to repair` });
}

/** Paid quick fix at the counter: quote, client signs on the tablet, pays, fixed on the spot. */
export async function counterQuickFix(s: Staff, jobId: string, lines: Line[], signatureKey: string) {
  const j = await job(jobId);
  expect(j.status, ["checked_in", "triage"]);
  const q = await createQuote(s, jobId, lines);
  const ls = await quoteLinesOf(q.id);
  const sum = total(ls);
  const d = db();
  await d.batch([
    d.update(quoteLines).set({ accepted: true }).where(eq(quoteLines.quoteId, q.id)),
    d.update(quotes).set({ state: "approved", approvedBy: s.userId, sentAt: new Date(), respondedAt: new Date(), signatureKey, approvedTotal: sum }).where(eq(quotes.id, q.id)),
  ]);
  const actor = staffActor(s);
  await transitionJob({ jobId, to: "quote_sent", actor, note: "Quoted at the counter", silent: true });
  await transitionJob({ jobId, to: "quote_approved", actor: { type: "client", id: j.clientId }, note: `Approved and signed at the counter (${money(sum)} AED)`, silent: true });
  await recordPayment(jobId, "counter", actor);
  await transitionJob({ jobId, to: "repairing", actor, note: "Quick fix at the counter", silent: true });
  await transitionJob({ jobId, to: "ready", actor });
  await startTimer({ tenantId: s.tenantId, waitingOn: "collection", jobId });
}

// ─── Collection ──────────────────────────────────────────────────────────────

const COLLECTABLE: StatusCode[] = ["ready", "quote_declined", "not_repairable"];

export async function sendCollectionCode(s: Staff, jobId: string) {
  const j = await job(jobId);
  expect(j.status, COLLECTABLE);
  const c = await db().query.clients.findFirst({ where: (x, { eq }) => eq(x.id, j.clientId) });
  must(c, "Client not found");
  const r = await issueOtp({ tenantId: j.tenantId, phone: c.phone, purpose: "collection", jobId, clientId: c.id });
  must(r.ok, r.ok ? "" : r.error);
  await addJobEvent({ jobId, type: "system", actorType: "staff", actorId: s.userId, note: "Collection code sent on WhatsApp" });
}

/** Closes the job with the client's code (scene 15), or a supervisor override with a reason. */
export async function collect(s: Staff & { role: string }, jobId: string, code: string | null, overrideReason?: string) {
  const j = await job(jobId);
  expect(j.status, COLLECTABLE);
  const c = await db().query.clients.findFirst({ where: (x, { eq }) => eq(x.id, j.clientId) });
  must(c, "Client not found");
  if (overrideReason) {
    must(["supervisor", "store_manager", "admin"].includes(s.role), "Only a line manager can close without the code.");
  } else {
    must(code && (await verifyOtp({ tenantId: j.tenantId, phone: c.phone, purpose: "collection", code, jobId })), "That code didn't match. Ask the client to read the latest code.");
  }
  await stopTimers({ jobId });
  await cancelQueued(jobId, ["M19"]);
  await transitionJob({ jobId, to: "collected", actor: staffActor(s), note: overrideReason ? `Released without code: ${overrideReason}` : "Collection code verified" });
  await db().update(tags).set({ state: "free", jobId: null }).where(eq(tags.jobId, jobId));
  // Feedback link one hour later (a minute in demo mode).
  await sendJobMessage(jobId, "M23", undefined, new Date(Date.now() + (isDemo() ? 60_000 : 3_600_000)));
}

export async function leaveFeedback(clientId: string, jobId: string, stars: number, tags_: string[], comment: string) {
  const j = await job(jobId);
  must(j.clientId === clientId, "This link belongs to another number.");
  must(stars >= 1 && stars <= 5, "Pick 1 to 5 stars.");
  const d = db();
  const existing = await d.query.feedback.findFirst({ where: eq(feedback.jobId, jobId) });
  if (existing) await d.update(feedback).set({ stars, tags: tags_, comment }).where(eq(feedback.id, existing.id));
  else await d.insert(feedback).values({ jobId, stars, tags: tags_, comment });
  await addJobEvent({ jobId, type: "note", actorType: "client", actorId: clientId, note: `Rated ${stars}/5${comment ? `: "${comment}"` : ""}`, clientVisible: false });
  if (stars <= 3) await notify({ tenantId: j.tenantId, role: "store_manager", jobId, kind: "low_score", title: `${j.number} rated ${stars}/5`, body: comment });
}

/** Drops scheduled messages that no longer apply (quote reminders after an answer, collection reminders after pickup). */
export async function cancelQueued(jobId: string, codes: string[]) {
  await db().update(messages).set({ state: "cancelled" }).where(and(eq(messages.jobId, jobId), eq(messages.state, "queued"), inArray(messages.templateCode, codes)));
}
