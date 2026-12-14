import "server-only";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db, env } from "../db";
import { otps } from "../db/schema";
import { enqueueMessage } from "../messaging/outbox";
import { hmac, randomDigits, timingSafeEqual } from "./crypto";

const TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 30_000;

type Purpose = "login" | "collection";

/** Creates a 6-digit OTP and queues it on WhatsApp. Collection OTPs use template M21. */
export async function issueOtp(opts: { tenantId: string; phone: string; purpose: Purpose; jobId?: string; clientId?: string }) {
  const d = db();
  const recent = await d.query.otps.findFirst({
    where: and(eq(otps.tenantId, opts.tenantId), eq(otps.phone, opts.phone), eq(otps.purpose, opts.purpose)),
    orderBy: desc(otps.createdAt),
  });
  if (recent && Date.now() - recent.createdAt.getTime() < RESEND_COOLDOWN_MS) {
    return { ok: false as const, error: "Please wait a few seconds before requesting another code." };
  }

  const code = randomDigits(6);
  await d.insert(otps).values({
    tenantId: opts.tenantId,
    phone: opts.phone,
    purpose: opts.purpose,
    jobId: opts.jobId,
    codeHash: await hmac(env().AUTH_SECRET, `${opts.phone}:${code}`),
    expiresAt: new Date(Date.now() + TTL_MS),
  });

  await enqueueMessage({
    tenantId: opts.tenantId,
    phone: opts.phone,
    clientId: opts.clientId,
    jobId: opts.jobId,
    ...(opts.purpose === "collection"
      ? { templateCode: "M21", vars: { OTP: code } }
      : { body: `🔐 Your verification code is **${code}**\n\nIt expires in 5 minutes. Don't share it with anyone.` }),
  });
  return { ok: true as const };
}

export async function verifyOtp(opts: { tenantId: string; phone: string; purpose: Purpose; code: string; jobId?: string }) {
  const d = db();
  const row = await d.query.otps.findFirst({
    where: and(
      eq(otps.tenantId, opts.tenantId),
      eq(otps.phone, opts.phone),
      eq(otps.purpose, opts.purpose),
      isNull(otps.usedAt),
      gt(otps.expiresAt, new Date()),
      ...(opts.jobId ? [eq(otps.jobId, opts.jobId)] : []),
    ),
    orderBy: desc(otps.createdAt),
  });
  if (!row) return false;
  if (row.attempts >= MAX_ATTEMPTS) return false;

  const ok = timingSafeEqual(row.codeHash, await hmac(env().AUTH_SECRET, `${opts.phone}:${opts.code.trim()}`));
  await d
    .update(otps)
    .set(ok ? { usedAt: new Date() } : { attempts: row.attempts + 1 })
    .where(eq(otps.id, row.id));
  return ok;
}

/** Normalises UAE-style input to E.164 (+9715XXXXXXXX). Other countries must include the + prefix. */
export function normalisePhone(input: string): string | null {
  let p = input.replace(/[\s\-()]/g, "");
  if (p.startsWith("00")) p = "+" + p.slice(2);
  if (/^05\d{8}$/.test(p)) p = "+971" + p.slice(1);
  if (/^5\d{8}$/.test(p)) p = "+971" + p;
  return /^\+\d{8,15}$/.test(p) ? p : null;
}

export function maskPhone(p: string) {
  return p.length < 8 ? p : `${p.slice(0, 4)} ${p.slice(4, 6)} *** ${p.slice(-4)}`;
}
