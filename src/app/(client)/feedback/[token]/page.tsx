import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { feedback } from "@/lib/db/schema";
import { paths } from "@/lib/links";
import { clientJob } from "../../_lib/guard";
import { FeedbackForm } from "./FeedbackForm";

export const metadata = { title: "Rate your service" };

export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ thanks?: string }> }) {
  const { token } = await params;
  const r = await clientJob(token, paths.feedback(token));
  if ("block" in r) return r.block;
  const existing = await db().query.feedback.findFirst({ where: eq(feedback.jobId, r.ctx.job.id) });
  if ((await searchParams).thanks || existing) {
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center">
        <div className="text-4xl" aria-label={`${existing?.stars ?? 5} stars`} style={{ color: "#c9a227" }}>{"★".repeat(existing?.stars ?? 5)}</div>
        <h1 className="h2">Thank you</h1>
        <p className="muted">Your feedback helps the Jashanmal service team.</p>
      </div>
    );
  }
  return (
    <>
      <div>
        <span className="eyebrow num">{r.ctx.job.number}</span>
        <h1 className="h2 mt-1">How did we do?</h1>
      </div>
      <FeedbackForm token={token} />
    </>
  );
}
