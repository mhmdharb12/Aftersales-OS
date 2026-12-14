import { latestQuote } from "@/lib/jobs/workflow";
import { paths } from "@/lib/links";
import { ButtonLink, Card } from "@/components/ui";
import { clientJob } from "../../_lib/guard";
import { PayForm } from "./PayForm";

export const metadata = { title: "Pay" };

/** Demo payment page: looks like a gateway, always succeeds (scene 12). */
export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ paid?: string }> }) {
  const { token } = await params;
  const r = await clientJob(token, paths.pay(token));
  if ("block" in r) return r.block;
  const { job, brand, product } = r.ctx;
  const q = await latestQuote(job.id);
  const paid = !["quote_approved"].includes(job.status) || (await searchParams).paid;
  if (paid && job.status !== "quote_approved") {
    return (
      <div className="flex flex-col items-center gap-4 py-6 text-center">
        <svg viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="var(--success)" strokeWidth="2.2" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>
        <h1 className="h2">Payment received</h1>
        <p className="muted">{q?.approvedTotal ?? ""} AED for {job.number}. Your repair is now scheduled.</p>
        <ButtonLink href={paths.receipt(token)} variant="secondary" block>View receipt</ButtonLink>
        <ButtonLink href={paths.track(token)} block>Track my repair</ButtonLink>
      </div>
    );
  }
  return (
    <>
      <div>
        <span className="eyebrow num">{job.number}</span>
        <h1 className="h2 mt-1">Pay for your repair</h1>
        <p className="body-sm muted">{brand?.name} {product?.name?.toLowerCase()}</p>
      </div>
      <Card className="flex items-center justify-between"><span className="muted">Amount</span><span className="h2 num">{q?.approvedTotal ?? 0} AED</span></Card>
      <PayForm token={token} amount={q?.approvedTotal ?? 0} />
      <p className="body-sm subtle text-center">Demo payment page. No card is charged. You can also pay at the counter.</p>
    </>
  );
}
