"use server";
import { headers } from "next/headers";
import { requireClient } from "@/lib/auth/session";
import { loadJob } from "@/lib/jobs/context";
import { FlowError, answerQuote, latestQuote, leaveFeedback, recordPayment } from "@/lib/jobs/workflow";
import { saveDataUrl } from "@/lib/files";
import { paths } from "@/lib/links";

type Res = { ok: true; next: string } | { ok: false; error: string };

async function guard(token: string) {
  const s = await requireClient(paths.track(token));
  const ctx = await loadJob({ publicToken: token });
  if (!ctx || ctx.job.clientId !== s.clientId) throw new FlowError("This link belongs to another number.");
  return { s, ctx };
}
const wrap = async (fn: () => Promise<string>): Promise<Res> => {
  try {
    return { ok: true, next: await fn() };
  } catch (e) {
    if (e instanceof FlowError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
};

export async function submitQuote(token: string, acceptedIds: string[], signature: string | null): Promise<Res> {
  return wrap(async () => {
    const { s, ctx } = await guard(token);
    const q = await latestQuote(ctx.job.id);
    if (!q) throw new FlowError("No quote yet.");
    const sig = signature && acceptedIds.length ? await saveDataUrl(signature, { kind: "signature", jobId: ctx.job.id }) : null;
    const h = await headers();
    const r = await answerQuote(s.clientId, q.id, acceptedIds, sig, h.get("cf-connecting-ip") ?? h.get("x-forwarded-for"));
    return r.total > 0 ? paths.pay(token) : paths.track(token);
  });
}

/** Fake gateway: any card succeeds. A real provider (Network, Telr, Checkout) replaces this later. */
export async function fakePay(token: string): Promise<Res> {
  return wrap(async () => {
    const { s, ctx } = await guard(token);
    await recordPayment(ctx.job.id, "link", { type: "client", id: s.clientId }, `DEMO-${Date.now().toString(36).toUpperCase()}`);
    return `${paths.pay(token)}?paid=1`;
  });
}

export async function sendFeedback(token: string, stars: number, tags: string[], comment: string): Promise<Res> {
  return wrap(async () => {
    const { s, ctx } = await guard(token);
    await leaveFeedback(s.clientId, ctx.job.id, stars, tags, comment);
    return `${paths.feedback(token)}?thanks=1`;
  });
}
