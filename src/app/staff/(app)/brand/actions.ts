"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import { FlowError, brandDecision } from "@/lib/jobs/workflow";

export async function decide(claimId: string, decision: "approve" | "reject" | "info", text: string, photos: string[] = []) {
  const s = await requireStaff(["brand", "admin"]);
  try {
    await brandDecision(s, claimId, decision, text, photos);
  } catch (e) {
    if (e instanceof FlowError) return { ok: false as const, error: e.message };
    throw e;
  }
  revalidatePath("/staff/brand");
  return { ok: true as const };
}
