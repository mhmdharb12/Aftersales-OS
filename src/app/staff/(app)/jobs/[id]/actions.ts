"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import type { StaffRole } from "@/lib/domain/roles";
import * as wf from "@/lib/jobs/workflow";
import { addJobEvent } from "@/lib/jobs/transition";
import { saveDataUrl } from "@/lib/files";

type Res = { ok: true } | { ok: false; error: string };

const TECH: StaffRole[] = ["technician", "supervisor", "admin"];
const SUP: StaffRole[] = ["supervisor", "store_manager", "admin"];
const DESK: StaffRole[] = ["advisor", "supervisor", "store_manager", "admin"];
const ANY: StaffRole[] = ["advisor", "technician", "supervisor", "comms", "store_manager", "admin"];

async function run(roles: StaffRole[], fn: (s: Awaited<ReturnType<typeof requireStaff>>) => Promise<unknown>): Promise<Res> {
  const s = await requireStaff(roles);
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
export const submitFindings = async (jobId: string, findings: string, photos: string[], lines: wf.Line[]) => run(TECH, (s) => wf.submitFindings(s, jobId, findings, photos, lines));
export const escalate = async (jobId: string, reason: "needs_approval" | "needs_part" | "unsure_diagnosis" | "other", note: string) => run(TECH, (s) => wf.escalate(s, jobId, reason, note));
export const awaitingParts = async (jobId: string, part: string, date: string) => run([...TECH, ...SUP], (s) => wf.awaitingParts(s, jobId, part, date));
export const startRepair = async (jobId: string) => run([...TECH, "advisor"], (s) => wf.startRepair(s, jobId));
export const repairDone = async (jobId: string, note: string, photos: string[]) => run(TECH, (s) => wf.repairDone(s, jobId, note, photos));

export const sendClaim = async (jobId: string, note: string) => run(SUP, (s) => wf.sendClaim(s, jobId, note));
export const replyToBrand = async (jobId: string, note: string) => run(SUP, (s) => wf.replyToBrand(s, jobId, note));
export const approveAndSendQuote = async (jobId: string, lines: wf.Line[], note?: string) => run(SUP, (s) => wf.approveAndSendQuote(s, jobId, lines, note));
export const qaPass = async (jobId: string, checklist: string[]) => run(SUP, (s) => wf.qaPass(s, jobId, checklist));
export const qaFail = async (jobId: string, note: string) => run(SUP, (s) => wf.qaFail(s, jobId, note));
export const notRepairable = async (jobId: string, reason: string) => run(SUP, (s) => wf.notRepairable(s, jobId, reason));
export const resolveEscalation = async (id: string, note: string) => run(SUP, (s) => wf.resolveEscalation(s, id, note));

export const sendCollectionCode = async (jobId: string) => run(DESK, (s) => wf.sendCollectionCode(s, jobId));
export const collect = async (jobId: string, code: string | null, override?: string) => run(DESK, (s) => wf.collect(s, jobId, code, override));
export const counterPayment = async (jobId: string) => run(DESK, (s) => wf.recordPayment(jobId, "counter", { type: "staff", id: s.userId }));
export const counterQuickFix = async (jobId: string, lines: wf.Line[], signature: string) =>
  run(DESK, async (s) => wf.counterQuickFix(s, jobId, lines, await saveDataUrl(signature, { kind: "signature", jobId, by: s.userId })));

export const addNote = async (jobId: string, note: string) =>
  run(ANY, (s) => addJobEvent({ jobId, type: "note", actorType: "staff", actorId: s.userId, note }));
