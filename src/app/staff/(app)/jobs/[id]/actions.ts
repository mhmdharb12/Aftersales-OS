"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import { ACTS, type StaffRole } from "@/lib/domain/roles";
import * as wf from "@/lib/jobs/workflow";
import { addJobEvent } from "@/lib/jobs/transition";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { verifyPin } from "@/lib/auth/crypto";

type Res = { ok: true } | { ok: false; error: string };

// Each step can only be done by its owner (see ACTS); others can view the job.
const TECH: StaffRole[] = [...ACTS.workshop];
const SUP: StaffRole[] = [...ACTS.line];
const DESK: StaffRole[] = [...ACTS.desk];
const RELEASE: StaffRole[] = [...ACTS.release];
const ANY: StaffRole[] = ["advisor", "technician", "supervisor", "comms", "store_manager", "admin"];

async function run(roles: StaffRole[], fn: (s: Awaited<ReturnType<typeof requireStaff>>) => Promise<unknown>): Promise<Res> {
  const s = await requireStaff();
  if (!roles.includes(s.role)) return { ok: false, error: "This step belongs to another role. You can view it but not change it." };
  try {
    await fn(s);
  } catch (e) {
    if (e instanceof wf.FlowError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Try again." };
  }
  revalidatePath("/staff", "layout");
  return { ok: true };
}

export const startInspection = async (jobId: string) => run(TECH, (s) => wf.startInspection(s, jobId));
export const submitFindings = async (jobId: string, findings: string, photos: string[], lines: wf.Line[], askCover = false) => run(TECH, (s) => wf.submitFindings(s, jobId, findings, photos, lines, askCover));
export const askManager = async (jobId: string, question: string) => run(TECH, (s) => wf.askManager(s, jobId, question));
export const awaitingParts = async (jobId: string, part: string, date: string) => run(TECH, (s) => wf.awaitingParts(s, jobId, part, date));
export const startRepair = async (jobId: string) => run(TECH, (s) => wf.startRepair(s, jobId));
export const proposeNotRepairable = async (jobId: string, reason: string) => run(TECH, (s) => wf.proposeNotRepairable(s, jobId, reason));
export const repairDone = async (jobId: string, note: string, photos: string[]) => run(TECH, (s) => wf.repairDone(s, jobId, note, photos));

export const coverByWarranty = async (jobId: string, lines: wf.Line[], note: string) => run(SUP, (s) => wf.coverByWarranty(s, jobId, lines, note));
export const replyToBrand = async (jobId: string, note: string, photos: string[] = []) => run(SUP, (s) => wf.replyToBrand(s, jobId, note, photos));
export const approveAndSendQuote = async (jobId: string, lines: wf.Line[], note?: string) => run(SUP, (s) => wf.approveAndSendQuote(s, jobId, lines, note));
export const qaPass = async (jobId: string, checklist: string[]) => run(SUP, (s) => wf.qaPass(s, jobId, checklist));
export const qaFail = async (jobId: string, note: string) => run(SUP, (s) => wf.qaFail(s, jobId, note));
export const notRepairable = async (jobId: string, reason: string) => run(SUP, (s) => wf.notRepairable(s, jobId, reason));
export const approveNotRepairable = async (id: string, reason: string) => run(SUP, (s) => wf.approveNotRepairable(s, id, reason));
export const resolveEscalation = async (id: string, note: string) => run(SUP, (s) => wf.resolveEscalation(s, id, note));

export const sendCollectionCode = async (jobId: string) => run(DESK, (s) => wf.sendCollectionCode(s, jobId));
export const collect = async (jobId: string, code: string) => run(DESK, (s) => wf.collect(s, jobId, code));
export const releaseWithoutCode = async (jobId: string, reason: string) => run(RELEASE, (s) => wf.collect(s, jobId, null, reason));
/** Front desk releases without the client's code; the store manager approves by typing their PIN on the desk device. */
export const releaseWithManagerPin = async (jobId: string, reason: string, pin: string) =>
  run(DESK, async (s) => {
    if (!reason.trim()) throw new wf.FlowError("Write why it's released without the code.");
    const mgrs = await db().query.users.findMany({ where: and(eq(users.tenantId, s.tenantId), eq(users.active, true), inArray(users.role, ["store_manager", "admin"])) });
    mgrs.sort((x, y) => (x.role === "store_manager" ? 0 : 1) - (y.role === "store_manager" ? 0 : 1));
    let ok: (typeof mgrs)[number] | null = null;
    for (const m of mgrs) if (await verifyPin(pin, m.pinHash)) { ok = m; break; }
    if (!ok) throw new wf.FlowError("That's not the store manager's PIN.");
    await wf.collect(s, jobId, null, reason, { id: ok.id, name: ok.name });
  });
export const counterPayment = async (jobId: string) => run(DESK, (s) => wf.recordPayment(jobId, "counter", { type: "staff", id: s.userId }));

export const addNote = async (jobId: string, note: string) =>
  run(ANY, (s) => addJobEvent({ jobId, type: "note", actorType: "staff", actorId: s.userId, note }));
