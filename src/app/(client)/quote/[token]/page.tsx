import { latestClaim, latestQuote, quoteLinesOf } from "@/lib/jobs/workflow";
import { paths } from "@/lib/links";
import { ButtonLink, Card, StatusPill } from "@/components/ui";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { clientJob } from "../../_lib/guard";
import { QuoteForm } from "./QuoteForm";

export const metadata = { title: "Your repair quote" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await clientJob(token, paths.quote(token));
  if ("block" in r) return r.block;
  const { job, brand, product } = r.ctx;
  const [quote, claim] = await Promise.all([latestQuote(job.id), latestClaim(job.id)]);
  const lines = quote ? await quoteLinesOf(quote.id) : [];
  const head = (
    <div>
      <span className="eyebrow num">{job.number} · repair quote</span>
      <h1 className="h2 mt-1">{brand?.name} {product?.name?.toLowerCase()}</h1>
    </div>
  );
  if (!quote || !["sent", "approved", "partially_approved", "declined"].includes(quote.state)) {
    return (
      <>
        <LiveRefresh />
        {head}
        {claim?.state === "rejected" && <div className="inset body-sm" style={{ background: "var(--warning-bg)" }}><b>{brand?.name} could not approve the warranty:</b> {claim.reason}</div>}
        <Card><p className="font-semibold">We&apos;re preparing your quote.</p><p className="body-sm muted mt-1">This page updates by itself, and we&apos;ll message you on WhatsApp.</p></Card>
      </>
    );
  }
  if (quote.state !== "sent") {
    return (
      <>
        {head}
        <Card className="flex flex-col gap-3">
          <StatusPill tone={quote.state === "declined" ? "neutral" : "success"}>{quote.state === "declined" ? "Declined" : quote.state === "approved" ? "Approved" : "Partially approved"}</StatusPill>
          {quote.approvedTotal ? <p>You approved <b>{quote.approvedTotal} AED</b>.</p> : <p>You declined the repair. Your item is ready to collect at no charge.</p>}
          <ButtonLink href={paths.quotePdf(token)} variant="secondary" block>View signed quote</ButtonLink>
          {job.status === "quote_approved" && <ButtonLink href={paths.pay(token)} size="lg" block>Pay {quote.approvedTotal} AED</ButtonLink>}
          <ButtonLink href={paths.track(token)} variant="ghost" block>Track my repair</ButtonLink>
        </Card>
      </>
    );
  }
  return (
    <>
      {head}
      {claim?.state === "rejected" && <div className="inset body-sm" style={{ background: "var(--warning-bg)" }}><b>{brand?.name} could not approve the warranty:</b> {claim.reason}</div>}
      <QuoteForm token={token} lines={lines.map((l) => ({ id: l.id, description: l.description, kind: l.kind, amount: l.qty * l.unitPrice }))} />
    </>
  );
}
