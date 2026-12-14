"use server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { tags } from "@/lib/db/schema";
import { requireStaff } from "@/lib/auth/session";
import { normaliseUid } from "@/lib/device/tag-uid";

export async function resolveTag(rawUid: string): Promise<{ jobId: string | null }> {
  const staff = await requireStaff();
  const tag = await db().query.tags.findFirst({
    where: and(eq(tags.uid, normaliseUid(rawUid)), eq(tags.tenantId, staff.tenantId), eq(tags.state, "paired")),
  });
  return { jobId: tag?.jobId ?? null };
}
