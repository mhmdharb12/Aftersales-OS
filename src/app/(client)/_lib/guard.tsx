import "server-only";
import Link from "next/link";
import { requireClient } from "@/lib/auth/session";
import { loadJob, type JobContext } from "@/lib/jobs/context";
import { maskPhone } from "@/lib/auth/otp";
import { notFound } from "next/navigation";

/**
 * Client pages open from WhatsApp links: phone + OTP first (30-day session), then the job must belong to that phone.
 * Returns the job, or a screen asking to verify with the right number.
 */
export async function clientJob(token: string, here: string): Promise<{ ctx: JobContext; clientId: string } | { block: React.ReactNode }> {
  const session = await requireClient(here);
  const ctx = await loadJob({ publicToken: token });
  if (!ctx) notFound();
  if (ctx.job.clientId !== session.clientId) {
    return {
      block: (
        <div className="flex flex-col gap-3 py-8 text-center">
          <h1 className="h2">This link is for another number</h1>
          <p className="muted body-sm">It belongs to {maskPhone(ctx.client.phone)}. Verify with that number to open it.</p>
          <Link className="btn btn-primary btn-lg" href={`/verify?next=${encodeURIComponent(here)}&switch=1`}>Verify another number</Link>
        </div>
      ),
    };
  }
  return { ctx, clientId: session.clientId };
}
