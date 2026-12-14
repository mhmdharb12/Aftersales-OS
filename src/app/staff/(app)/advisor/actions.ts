"use server";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { bookings, brands, devices, jobEvents, jobs, tags } from "@/lib/db/schema";
import { requireStaff } from "@/lib/auth/session";
import { callToken, markArrived, upsertClient, waitingLine } from "@/lib/queue";
import { localDate } from "@/lib/time";
import { nextJobNumber, publicToken } from "@/lib/ids";
import { saveDataUrl } from "@/lib/files";
import { normalisePhone } from "@/lib/auth/otp";
import { normaliseUid } from "@/lib/device/tag-uid";
import { sendJobMessage, transitionJob } from "@/lib/jobs/transition";
import { startTimer } from "@/lib/sla/timers";

const ADVISOR = ["advisor", "supervisor", "store_manager", "admin"] as const;

export async function callNext() {
  const s = await requireStaff(ADVISOR);
  const [first] = await waitingLine(s.tenantId);
  if (!first) return { ok: false as const, error: "No one is waiting." };
  await callToken(first.id, s.userId);
  revalidatePath("/staff/advisor");
  return { ok: true as const, token: first.token };
}

export async function callBooking(id: string) {
  const s = await requireStaff(ADVISOR);
  const b = await db().query.bookings.findFirst({ where: and(eq(bookings.id, id), eq(bookings.tenantId, s.tenantId)) });
  if (!b) return;
  await callToken(b.id, s.userId);
  revalidatePath("/staff/advisor");
}

/** Advisor scans the client's QR (or types TS001): opens the booking, marking it arrived/serving as needed. */
export async function openBooking(scanned: string): Promise<{ ok: true; bookingId: string } | { ok: false; error: string }> {
  const s = await requireStaff(ADVISOR);
  const d = db();
  const text = scanned.trim();
  const fromUrl = /\/q\/([\w-]+)/.exec(text)?.[1];
  let b = fromUrl
    ? await d.query.bookings.findFirst({ where: and(eq(bookings.publicToken, fromUrl), eq(bookings.tenantId, s.tenantId)) })
    : /^(TS|WI)\d{1,3}$/i.test(text)
      ? await d.query.bookings.findFirst({
          where: and(eq(bookings.tenantId, s.tenantId), eq(bookings.serviceDate, localDate()), eq(bookings.token, text.toUpperCase().replace(/^(TS|WI)(\d+)$/, (_, k, n) => `${k}${n.padStart(3, "0")}`))),
        })
      : undefined;
  if (!b) return { ok: false, error: "That code isn't a token for today." };
  if (b.state === "done") return { ok: false, error: `${b.token} was already served.` };
  if (b.state === "booked") b = await markArrived(b.id);
  if (b.state !== "serving") {
    await d.update(bookings).set({ state: "serving", calledAt: b.calledAt ?? new Date(), calledBy: b.calledBy ?? s.userId }).where(eq(bookings.id, b.id));
  }
  revalidatePath("/staff/advisor");
  return { ok: true, bookingId: b.id };
}

export type CheckInInput = {
  bookingId?: string;
  clientId?: string;
  phone?: string;
  name: string;
  brandId: string;
  productTypeId?: string;
  model?: string;
  serial?: string;
  purchaseDate?: string;
  invoiceKeys: string[];
  problem: string;
  accessories: string[];
  condition?: string;
  photoKeys: string[];
  signature?: string | null;
  underWarranty: boolean;
  faultCovered: boolean | null; // null = unsure, ask the brand
  quickFix: boolean;
  tagUid?: string;
};

/**
 * Check-in + triage in one step (scenes 4 and 5). Creates the device and job, sends M04, then:
 *  Path A (covered + quick): fixed at the desk, straight to Ready (M18).
 *  Path B (covered or unsure, not quick): tag paired, waits for the technician.
 *  Path C (not covered): tag paired for the workshop, or, if quick, quoted at the counter.
 */
export async function checkIn(input: CheckInInput): Promise<{ ok: true; jobId: string; next: string } | { ok: false; error: string }> {
  const s = await requireStaff(ADVISOR);
  const d = db();
  const tenantId = s.tenantId;

  const path: "A" | "B" | "C" =
    !input.underWarranty || input.faultCovered === false ? "C" : input.faultCovered === true && input.quickFix ? "A" : "B";
  const atCounter = path === "A" || (path === "C" && input.quickFix);
  const uid = input.tagUid ? normaliseUid(input.tagUid) : null;
  if (!atCounter && !uid) return { ok: false, error: "Tap a blank tag to pair it with this job." };
  if (!input.brandId) return { ok: false, error: "Choose the brand." };
  if (uid) {
    const t = await d.query.tags.findFirst({ where: eq(tags.uid, uid) });
    if (t?.state === "paired" && t.jobId) {
      const other = await d.query.jobs.findFirst({ where: eq(jobs.id, t.jobId) });
      if (other && !["collected", "cancelled"].includes(other.status)) return { ok: false, error: `This tag is already on ${other.number}. Use a blank tag.` };
    }
  }

  const booking = input.bookingId ? await d.query.bookings.findFirst({ where: and(eq(bookings.id, input.bookingId), eq(bookings.tenantId, tenantId)) }) : undefined;
  let clientId = booking?.clientId ?? input.clientId;
  if (!clientId) {
    if (!input.phone) return { ok: false, error: "Client phone is missing." };
    const phone = normalisePhone(input.phone);
    if (!phone) return { ok: false, error: "Enter a valid client mobile number." };
    clientId = (await upsertClient(tenantId, phone, input.name)).id;
  } else if (input.name) {
    const c = await d.query.clients.findFirst({ where: (c, { eq }) => eq(c.id, clientId!) });
    if (c) await upsertClient(tenantId, c.phone, input.name);
  }
  const branchId = booking?.branchId ?? s.branchId ?? (await d.query.branches.findFirst())!.id;

  const [device] = await d
    .insert(devices)
    .values({
      tenantId, clientId, brandId: input.brandId, productTypeId: input.productTypeId || null,
      model: input.model || null, serial: input.serial || null, purchaseDate: input.purchaseDate || null,
      invoiceFileKey: input.invoiceKeys[0] ?? null,
    })
    .returning();

  const number = await nextJobNumber(d, tenantId);
  const [job] = await d
    .insert(jobs)
    .values({
      tenantId, branchId, number, clientId, deviceId: device.id, bookingId: booking?.id, status: "checked_in",
      triagePath: path, underWarranty: input.underWarranty, faultCovered: input.faultCovered, quickFix: input.quickFix,
      reportedProblem: input.problem, accessories: input.accessories, condition: input.condition || null,
      advisorId: s.userId, publicToken: publicToken(18),
    })
    .returning();

  const sig = input.signature ? await saveDataUrl(input.signature, { kind: "signature", jobId: job.id, by: s.userId }) : null;
  if (sig) await d.update(jobs).set({ checkInSignatureKey: sig }).where(eq(jobs.id, job.id));

  const coverage = input.faultCovered === null ? "coverage unclear, ask brand" : input.faultCovered ? "covered" : "not covered";
  await d.batch([
    d.insert(jobEvents).values({ jobId: job.id, type: "status", toStatus: "checked_in", actorType: "staff", actorId: s.userId, note: input.problem, clientVisible: true, fileKeys: [...input.photoKeys, ...input.invoiceKeys] }),
    d.insert(jobEvents).values({
      jobId: job.id, type: "note", actorType: "staff", actorId: s.userId,
      note: `Triage: ${input.underWarranty ? "under warranty" : "not under warranty"}, ${coverage}, ${input.quickFix ? "quick fix" : "needs workshop"} → Path ${path}`,
    }),
    ...(booking ? [d.update(bookings).set({ state: "done" }).where(eq(bookings.id, booking.id))] : []),
  ]);

  if (uid) {
    await d
      .insert(tags)
      .values({ uid, tenantId, jobId: job.id, pairedAt: new Date(), pairedBy: s.userId, state: "paired" })
      .onConflictDoUpdate({ target: tags.uid, set: { jobId: job.id, pairedAt: new Date(), pairedBy: s.userId, state: "paired" } });
    await d.insert(jobEvents).values({ jobId: job.id, type: "tag", actorType: "staff", actorId: s.userId, note: `Tag ${uid} paired` });
  }

  await sendJobMessage(job.id, "M04");

  if (path === "A") {
    await transitionJob({ jobId: job.id, to: "repairing", actor: { type: "staff", id: s.userId }, note: "Quick fix at the desk, free (warranty)", silent: true });
    await transitionJob({ jobId: job.id, to: "ready", actor: { type: "staff", id: s.userId } });
    await startTimer({ tenantId, waitingOn: "collection", jobId: job.id });
    revalidatePath("/staff/advisor");
    return { ok: true, jobId: job.id, next: `/staff/jobs/${job.id}` };
  }
  if (atCounter) {
    revalidatePath("/staff/advisor");
    return { ok: true, jobId: job.id, next: `/staff/advisor/counter/${job.id}` };
  }
  await startTimer({ tenantId, waitingOn: "inspection_start", jobId: job.id });
  revalidatePath("/staff/advisor");
  return { ok: true, jobId: job.id, next: `/staff/jobs/${job.id}` };
}

/** Brand warranty period check for the triage hint. */
export async function warrantyHint(brandId: string, purchaseDate: string) {
  await requireStaff(ADVISOR);
  const b = await db().query.brands.findFirst({ where: eq(brands.id, brandId) });
  if (!b || !purchaseDate) return null;
  const end = new Date(purchaseDate);
  end.setMonth(end.getMonth() + b.warrantyMonths);
  return { months: b.warrantyMonths, until: end.toISOString().slice(0, 10), inWarranty: end.getTime() >= Date.now() };
}

export async function markNoShow(id: string) {
  const s = await requireStaff(ADVISOR);
  await db().update(bookings).set({ state: "no_show" }).where(and(eq(bookings.id, id), eq(bookings.tenantId, s.tenantId), inArray(bookings.state, ["arrived", "called", "serving"])));
  revalidatePath("/staff/advisor");
}
