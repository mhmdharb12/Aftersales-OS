import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "../db";
import { claims, escalations, feedback, jobEvents, jobs, messages, notifications, payments, quoteLines, quotes, tags } from "../db/schema";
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

/**
 * Technician sends findings, photos and the parts needed to the line manager. The job moves to
 * "Inspection done" (M25); the line manager then decides: covered by warranty, or quote the client.
 */
export async function submitFindings(s: Staff, jobId: string, findings: string, photoKeys: string[], lines: Line[], askCover = false) {
  const j = await job(jobId);
  expect(j.status, ["inspecting", "inspected"]);
  must(findings.trim(), "Write what you found.");
  await db().update(jobs).set({ findings: findings.trim(), findingsAt: new Date(), updatedAt: new Date() }).where(eq(jobs.id, jobId));
  await addJobEvent({ jobId, type: "note", actorType: "staff", actorId: s.userId, note: `Findings: ${findings.trim()}`, fileKeys: photoKeys });
  // The desk already confirmed the fault is covered: free repair starts now, no line manager step,
  // unless the technician flags that the fault doesn't look covered after all.
  if (j.status === "inspecting" && j.underWarranty && j.faultCovered === true && !askCover) {
    await transitionJob({ jobId, to: "inspected", actor: staffActor(s) });
    await coverByWarranty(s, jobId, lines, "Covered (confirmed at the desk)", true);
    return;
  }
  if (lines.length) await createQuote(s, jobId, lines, "pending_approval");
  await transitionJob({ jobId, to: "inspected", actor: staffActor(s), silent: j.status === "inspected" });
  await startTimer({ tenantId: s.tenantId, waitingOn: "supervisor_decision", jobId });
  await notify({ tenantId: s.tenantId, role: "supervisor", jobId, kind: "decision", title: `${j.number}: inspection done, needs your decision` });
}

/** Technician asks the line manager a question about a job (replaces the old escalation reasons). */
export async function askManager(s: Staff, jobId: string, question: string) {
  const j = await job(jobId);
  must(question.trim(), "Write your question.");
  await db().insert(escalations).values({ jobId, raisedBy: s.userId, reason: "other", note: question.trim() });
  await addJobEvent({ jobId, type: "escalation", actorType: "staff", actorId: s.userId, note: `Asked the line manager: ${question.trim()}` });
  await notify({ tenantId: s.tenantId, role: "supervisor", jobId, kind: "escalation", title: `${j.number}: technician has a question`, body: question.trim() });
}

export async function resolveEscalation(s: Staff, escalationId: string, note: string) {
  const e = await db().query.escalations.findFirst({ where: eq(escalations.id, escalationId) });
  must(e, "Escalation not found");
  await db().update(escalations).set({ state: "resolved", resolvedBy: s.userId, resolvedAt: new Date(), note: e.note ? `${e.note}\n→ ${note}` : note }).where(eq(escalations.id, e.id));
  await addJobEvent({ jobId: e.jobId, type: "escalation", actorType: "staff", actorId: s.userId, note: `Line manager answered: ${note}` });
  const j = await job(e.jobId);
  await notify({ tenantId: j.tenantId, userId: e.raisedBy ?? undefined, jobId: j.id, kind: "answer", title: `${j.number}: line manager answered`, body: note });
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

/** True once the job has failed QA: the client already heard "repair done", so the rework is silent. */
async function failedQaBefore(jobId: string) {
  return !!(await db().query.jobEvents.findFirst({ where: and(eq(jobEvents.jobId, jobId), eq(jobEvents.toStatus, "qa_failed")) }));
}

/**
 * Repair finished, to the line manager's quality check. After a failed QA the technician fixes it
 * straight from "QA failed" (its own screen), and the client is not sent "Repair done" a second time.
 */
export async function repairDone(s: Staff, jobId: string, note: string, photoKeys: string[]) {
  const j = await job(jobId);
  expect(j.status, ["repairing", "qa_failed"]);
  const rework = j.status === "qa_failed" || (await failedQaBefore(jobId));
  if (photoKeys.length || note) await addJobEvent({ jobId, type: "photo", actorType: "staff", actorId: s.userId, note: note || "After-repair photos", fileKeys: photoKeys });
  await transitionJob({ jobId, to: "repair_done", actor: staffActor(s), note: rework ? `Fixed after QA${note ? `: ${note}` : ""}` : note, silent: rework });
  await startTimer({ tenantId: s.tenantId, waitingOn: "qa", jobId });
  await notify({ tenantId: s.tenantId, role: "supervisor", jobId, kind: "qa", title: rework ? `${j.number}: fixed after QA, check again` : `${j.number}: repair done, ready for QA` });
}

const NOT_DONE: StatusCode[] = ["ready", "collected", "cancelled", "quote_declined", "not_repairable"];

/**
 * The technician says the item can't be repaired, with the reason. Works at any step, also under
 * warranty. Nothing changes for the client until the line manager approves it.
 */
export async function proposeNotRepairable(s: Staff, jobId: string, reason: string) {
  const j = await job(jobId);
  must(!NOT_DONE.includes(j.status as StatusCode), "This job is already finished.");
  must(reason.trim(), "Give the reason.");
  const open = await db().query.escalations.findFirst({ where: and(eq(escalations.jobId, jobId), eq(escalations.reason, "not_repairable"), eq(escalations.state, "open")) });
  must(!open, "Already sent to the line manager.");
  await db().insert(escalations).values({ jobId, raisedBy: s.userId, reason: "not_repairable", note: reason.trim() });
  await addJobEvent({ jobId, type: "escalation", actorType: "staff", actorId: s.userId, note: `Technician says not repairable: ${reason.trim()}` });
  await notify({ tenantId: s.tenantId, role: "supervisor", jobId, kind: "not_repairable", title: `${j.number}: technician says not repairable`, body: reason.trim() });
}

/** Line manager agrees: the job closes as not repairable and the client is told the reason (M24). */
export async function approveNotRepairable(s: Staff, escalationId: string, reason: string) {
  const e = await db().query.escalations.findFirst({ where: eq(escalations.id, escalationId) });
  must(e && e.state === "open" && e.reason === "not_repairable", "This request was already answered.");
  const text = reason.trim() || e.note || "Not repairable";
  await db().update(escalations).set({ state: "resolved", resolvedBy: s.userId, resolvedAt: new Date(), note: `${e.note ?? ""}\n→ Approved: not repairable` }).where(eq(escalations.id, e.id));
  await notRepairable(s, e.jobId, text);
  const j = await job(e.jobId);
  if (e.raisedBy) await notify({ tenantId: j.tenantId, userId: e.raisedBy, jobId: j.id, kind: "answer", title: `${j.number}: not repairable approved`, body: "The client has been told. It goes back at no charge." });
}

// ─── Line manager ────────────────────────────────────────────────────────────

/**
 * After inspection: the line manager confirms the fault is covered by warranty. The repair is free
 * and starts right away (M07); the brand claim is filed automatically after QA, so the job never
 * waits for the brand.
 */
export async function coverByWarranty(s: Staff, jobId: string, lines: Line[], note: string, byTechnician = false) {
  const j = await job(jobId);
  expect(j.status, ["inspected", "checked_in", "triage"]);
  // The parts list (as the line manager priced it) is kept for the brand claim; the client pays nothing.
  if (lines.some((l) => l.description.trim())) {
    const q = await createQuote(s, jobId, lines, "draft");
    await db().update(quotes).set({ approvedBy: s.userId }).where(eq(quotes.id, q.id));
  }
  await stopTimers({ jobId, waitingOn: "supervisor_decision" });
  await transitionJob({ jobId, to: "warranty_approved", actor: staffActor(s), note: note || "Covered by warranty", set: { ...(byTechnician ? {} : { supervisorId: s.userId }), faultCovered: true, underWarranty: true } });
  if (j.technicianId && !byTechnician) await notify({ tenantId: s.tenantId, userId: j.technicianId, jobId, kind: "go", title: `${j.number}: covered by warranty, start the repair` });
}

/** Files the warranty claim with the brand once a covered repair passes QA. Never blocks the job. */
async function fileClaim(s: Staff, j: Awaited<ReturnType<typeof job>>) {
  const d = db();
  const device = j.deviceId ? await d.query.devices.findFirst({ where: (x, { eq }) => eq(x.id, j.deviceId!) }) : null;
  if (!device) return;
  const parts = await latestQuote(j.id);
  const ls = parts ? await quoteLinesOf(parts.id) : [];
  const partsText = ls.length ? `Parts and labour: ${ls.map((l) => `${l.description} (${money(l.qty * l.unitPrice)} AED)`).join(", ")}` : "";
  const [claim] = await d.insert(claims).values({ jobId: j.id, brandId: device.brandId, sentBy: s.userId, findings: [j.findings, partsText].filter(Boolean).join("\n\n") }).returning();
  const t = await startTimer({ tenantId: s.tenantId, waitingOn: "brand_decision", jobId: j.id, claimId: claim.id });
  await d.update(claims).set({ slaDueAt: t.dueAt }).where(eq(claims.id, claim.id));
  await addJobEvent({ jobId: j.id, type: "system", actorType: "system", note: "Warranty claim sent to the brand for reimbursement" });
  await notify({ tenantId: s.tenantId, role: "brand", jobId: j.id, kind: "claim", title: `New warranty claim ${j.number}` });
}

/** Line manager answers the brand's question on a claim. Claim level only: the job carries on. */
export async function replyToBrand(s: Staff, jobId: string, note: string, photoKeys: string[] = []) {
  const claim = await latestClaim(jobId);
  must(claim && claim.state === "needs_info", "The brand isn't waiting for an answer on this job.");
  must(note.trim(), "Write your answer.");
  await db().update(claims).set({ state: "sent", findings: `${claim.findings ?? ""}\n\nMore info: ${note}` }).where(eq(claims.id, claim.id));
  await stopTimers({ jobId, waitingOn: "brand_info_request" });
  await startTimer({ tenantId: s.tenantId, waitingOn: "brand_decision", jobId, claimId: claim.id });
  await addJobEvent({ jobId, type: photoKeys.length ? "photo" : "system", actorType: "staff", actorId: s.userId, note: `Info sent to the brand: ${note}`, fileKeys: photoKeys.length ? photoKeys : undefined });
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
  expect(j.status, ["inspected", "inspecting", "checked_in", "triage", "quote_sent"]);
  const q = await createQuote(s, jobId, lines);
  const ls = await quoteLinesOf(q.id);
  await db().update(quotes).set({ state: "sent", approvedBy: s.userId, sentAt: new Date() }).where(eq(quotes.id, q.id));
  await stopTimers({ jobId, waitingOn: "supervisor_decision" });
  await transitionJob({ jobId, to: "quote_sent", actor: staffActor(s), note, vars: { total: money(total(ls)) }, set: { supervisorId: s.userId, ...(j.underWarranty ? { faultCovered: false } : {}) } });
  await startTimer({ tenantId: s.tenantId, waitingOn: "client_quote_approval", jobId });
}

export async function qaPass(s: Staff, jobId: string, checklist: string[]) {
  const j = await job(jobId);
  expect(j.status, ["repair_done", "quality_check"]);
  await stopTimers({ jobId, waitingOn: "qa" });
  await transitionJob({ jobId, to: "quality_check", actor: staffActor(s), note: `QA passed: ${checklist.join(", ")}` });
  await transitionJob({ jobId, to: "ready", actor: { type: "system" } });
  await scheduleCollectionReminders(jobId);
  // Covered repair: claim the cost back from the brand now. The client is never waiting on this.
  if (j.faultCovered && !(await latestClaim(jobId))) await fileClaim(s, j);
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
  const j = await job(jobId);
  must(!NOT_DONE.includes(j.status as StatusCode), "This job is already finished.");
  must(reason.trim(), "Give the reason.");
  await stopTimers({ jobId });
  await transitionJob({ jobId, to: "not_repairable", actor: staffActor(s), note: reason, vars: { reason } });
  await scheduleCollectionReminders(jobId);
}

// ─── Brand principal ─────────────────────────────────────────────────────────

export async function brandDecision(s: Staff & { brandId: string | null }, claimId: string, decision: "approve" | "reject" | "info", text: string, photoKeys: string[] = []) {
  const d = db();
  const claim = await d.query.claims.findFirst({ where: eq(claims.id, claimId) });
  must(claim, "Claim not found");
  must(!s.brandId || s.brandId === claim.brandId, "This claim belongs to another brand.");
  must(claim.state === "sent", "This claim was already answered.");
  await stopTimers({ jobId: claim.jobId, waitingOn: "brand_decision" });
  // Claim level only: the repair is already done, so the client and the job are not affected.
  if (decision === "approve") {
    await d.update(claims).set({ state: "approved", decidedBy: s.userId, decidedAt: new Date(), reason: text || null }).where(eq(claims.id, claim.id));
  } else if (decision === "reject") {
    must(text.trim(), "Give the reason.");
    await d.update(claims).set({ state: "rejected", decidedBy: s.userId, decidedAt: new Date(), reason: text }).where(eq(claims.id, claim.id));
  } else {
    must(text.trim(), "Write your question.");
    await d.update(claims).set({ state: "needs_info", reason: text }).where(eq(claims.id, claim.id));
    await startTimer({ tenantId: s.tenantId, waitingOn: "brand_info_request", jobId: claim.jobId });
  }
  const j = await job(claim.jobId);
  const verb = decision === "approve" ? "approved the claim" : decision === "reject" ? "rejected the claim" : "asked for more info";
  await addJobEvent({ jobId: j.id, type: photoKeys.length ? "photo" : "system", actorType: "brand", actorId: s.userId, note: `Brand ${verb}${text ? `: ${text}` : ""}`, fileKeys: photoKeys.length ? photoKeys : undefined });
  await notify({ tenantId: s.tenantId, role: "supervisor", jobId: j.id, kind: "brand_decision", title: `${j.number}: brand ${verb}`, body: text });
  if (decision === "reject") await notify({ tenantId: s.tenantId, role: "store_manager", jobId: j.id, kind: "brand_decision", title: `${j.number}: warranty claim rejected (cost stays with Jashanmal)`, body: text });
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
    await scheduleCollectionReminders(j.id);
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
export async function collect(s: Staff & { role: string }, jobId: string, code: string | null, overrideReason?: string, approver?: { id: string; name: string }) {
  const j = await job(jobId);
  expect(j.status, COLLECTABLE);
  const c = await db().query.clients.findFirst({ where: (x, { eq }) => eq(x.id, j.clientId) });
  must(c, "Client not found");
  if (overrideReason) {
    must(approver || ["store_manager", "admin"].includes(s.role), "Only the store manager can release without the code.");
  } else {
    must(code && (await verifyOtp({ tenantId: j.tenantId, phone: c.phone, purpose: "collection", code, jobId })), "That code didn't match. Ask the client to read the latest code.");
  }
  await stopTimers({ jobId });
  await cancelQueued(jobId, ["M19"]);
  await transitionJob({ jobId, to: "collected", actor: staffActor(s), note: overrideReason ? `Released without code${approver ? ` (approved by ${approver.name})` : ""}: ${overrideReason}` : "Collection code verified" });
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

/** Collection has no deadline: the client just gets friendly WhatsApp reminders (day 3, 7 and 14; 10 minutes in demo mode). */
async function scheduleCollectionReminders(jobId: string) {
  await cancelQueued(jobId, ["M19"]);
  const offsets = isDemo() ? [10 * 60_000] : [3, 7, 14].map((d) => d * 86_400_000);
  for (const ms of offsets) await sendJobMessage(jobId, "M19", undefined, new Date(Date.now() + ms));
}

/** Drops scheduled messages that no longer apply (quote reminders after an answer, collection reminders after pickup). */
export async function cancelQueued(jobId: string, codes: string[]) {
  await db().update(messages).set({ state: "cancelled" }).where(and(eq(messages.jobId, jobId), eq(messages.state, "queued"), inArray(messages.templateCode, codes)));
}
