import { and, asc, eq, inArray } from "drizzle-orm";
import { db, env } from "@/lib/db";
import { jobEvents, users } from "@/lib/db/schema";
import { clientGroupOf, statusDef } from "@/lib/domain/statuses";
import { latestQuote } from "@/lib/jobs/workflow";
import { paths } from "@/lib/links";
import { fmtWhen } from "@/lib/time";
import { ButtonLink, Card, GroupProgress, StatusPill, Timeline } from "@/components/ui";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { CueOnChange } from "@/components/feedback/Cues";
import { clientJob } from "../../_lib/guard";

export const metadata = { title: "Track your repair" };

/** What the client is told about each status, and what happens next. */
const NOW: Record<string, string> = {
  checked_in: "We've received your item. A technician will inspect it soon.",
  triage: "We've received your item. A technician will inspect it soon.",
  inspecting: "Our technician is inspecting it.",
  inspected: "Inspection done. We're checking the warranty and parts, and will update you shortly.",
  claim_sent: "We've sent a warranty claim to the brand and are waiting for their decision.",
  brand_needs_info: "We've sent a warranty claim to the brand and are waiting for their decision.",
  warranty_approved: "Covered by warranty. The repair is free and starts shortly.",
  warranty_rejected: "The brand couldn't approve the warranty. We're preparing a repair quote for you.",
  quote_sent: "Your quote is ready. Choose what you'd like us to fix and sign.",
  quote_approved: "Thanks for approving. Pay to start the repair, online or at the counter.",
  quote_declined: "We won't carry out the repair. Your item is ready to collect at no charge.",
  paid: "Payment received. Your repair is scheduled.",
  awaiting_parts: "We're waiting for a part.",
  repairing: "Our technician is repairing it.",
  repair_done: "The repair is done. It's going through a quality check.",
  quality_check: "Quality check passed.",
  qa_failed: "Our technician is repairing it.",
  ready: "Ready to collect. We'll send you a collection code at the desk.",
  not_repairable: "It can't be repaired. It's ready to collect at no charge.",
  collected: "Collected. Thank you for choosing Jashanmal.",
  on_hold: "On hold. Our team will contact you.",
};

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await clientJob(token, paths.track(token));
  if ("block" in r) return r.block;
  const { job, brand, product, device, branch } = r.ctx;
  const d = db();
  const events = await d.query.jobEvents.findMany({ where: and(eq(jobEvents.jobId, job.id), eq(jobEvents.clientVisible, true)), orderBy: asc(jobEvents.createdAt) });
  const ids = [...new Set(events.map((e) => e.actorId).filter(Boolean) as string[])];
  const staff = ids.length ? await d.query.users.findMany({ where: inArray(users.id, ids) }) : [];
  // Clients see team names; personal names only for client-facing staff.
  const who = (e: (typeof events)[number]) => {
    if (e.actorType === "client") return "You";
    if (e.actorType === "brand") return brand?.name ?? "Brand";
    const u = staff.find((s) => s.id === e.actorId);
    if (!u) return "Service center";
    return u.clientFacing ? `${u.name.replace(/\s*\(.*\)$/, "")}, ${u.teamLabel ?? ""}`.replace(/, $/, "") : (u.teamLabel ?? "Our team");
  };
  const quote = await latestQuote(job.id);
  const wa = (env() as unknown as { WHATSAPP_NUMBER?: string }).WHATSAPP_NUMBER;
  const items = events
    .filter((e) => e.type === "status" && e.toStatus)
    .map((e, i, arr) => ({
      id: e.id,
      title: statusDef(e.toStatus as never)?.label ?? e.toStatus,
      detail: [who(e), e.toStatus === "warranty_rejected" || e.toStatus === "not_repairable" ? e.note : null].filter(Boolean).join(" · "),
      time: fmtWhen(e.createdAt),
      state: (i === arr.length - 1 ? "now" : "done") as "now" | "done",
    }))
    .reverse();

  return (
    <>
      <LiveRefresh />
      {/* The page is open and the repair moves on (e.g. ready to collect): a short sound and vibration. */}
      <CueOnChange value={clientGroupOf(job.status)} kind={job.status === "ready" ? "done" : "alert"} />
      <div>
        <span className="eyebrow num">{job.number}</span>
        <h1 className="h2 mt-1">{brand?.name} {product?.name?.toLowerCase()}</h1>
        {device?.model && <p className="body-sm muted">{device.model}</p>}
      </div>
      <Card className="flex flex-col gap-4">
        <GroupProgress current={clientGroupOf(job.status)} />
        <div className="flex items-start gap-3">
          {/* The client's own words for the step (e.g. "Inspection done"), coloured by its stage. */}
          <StatusPill group={clientGroupOf(job.status)}>{statusDef(job.status)?.clientVisible ? statusDef(job.status)?.label : undefined}</StatusPill>
        </div>
        <p className="font-semibold">{NOW[job.status] ?? ""}</p>
        {(job.status === "quote_sent" || job.status === "warranty_rejected") && quote?.state === "sent" && <ButtonLink href={paths.quote(token)} size="lg" block>Review quote</ButtonLink>}
        {job.status === "quote_approved" && <ButtonLink href={paths.pay(token)} size="lg" block>Pay {quote?.approvedTotal} AED</ButtonLink>}
        {job.status === "collected" && <ButtonLink href={paths.feedback(token)} size="lg" block variant="secondary">Rate your service</ButtonLink>}
        {job.status === "awaiting_parts" && job.expectedPartsDate && <p className="body-sm muted">Expected: {job.expectedPartsDate}</p>}
      </Card>
      <Card>
        <Timeline items={items} />
      </Card>
      {wa && <ButtonLink href={`https://wa.me/${wa.replace(/\D/g, "")}?text=${encodeURIComponent(`Hi, about ${job.number}`)}`} variant="secondary" block>Chat with us on WhatsApp</ButtonLink>}
      <p className="body-sm subtle text-center">{branch.name} · {branch.address}<br />Reply to our WhatsApp messages anytime to talk to the team.</p>
    </>
  );
}
