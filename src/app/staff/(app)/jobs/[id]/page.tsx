import { waitingLabel } from "@/lib/sla/labels";
import { and, asc, count, desc, eq, inArray, isNull } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { escalations, jobEvents, messages, parts as partsT, quoteLines as quoteLinesT, slaTimers, users } from "@/lib/db/schema";
import { requireStaff } from "@/lib/auth/session";
import { loadJob } from "@/lib/jobs/context";
import { latestClaim, latestQuote, quoteLinesOf } from "@/lib/jobs/workflow";
import { fileUrl } from "@/lib/files";
import { fmtWhen } from "@/lib/time";
import { statusDef } from "@/lib/domain/statuses";
import { Card, CardHeader, SlaTimer, StatusPill, WaMessage, WaText } from "@/components/ui";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { ActionPanel } from "./ActionPanel";
import { maskCodes } from "@/lib/messaging/mask";

const PATH_LABEL: Record<string, string> = { A: "Quick fix", B: "Warranty", C: "Paid" };
const CLAIM_LABEL: Record<string, string> = { sent: "Waiting for the brand", needs_info: "Brand asked a question", approved: "Reimbursed by the brand", rejected: "Rejected (cost stays with Jashanmal)" };

const OPEN = (s: string) => !["collected", "cancelled", "ready"].includes(s);

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff(["advisor", "technician", "supervisor", "comms", "store_manager", "admin"]);
  const { id } = await params;
  const ctx = await loadJob({ id, tenantId: staff.tenantId });
  if (!ctx) notFound();
  const { job, client, device, brand, product, tag } = ctx;
  const d = db();
  const [events, msgs, timers, quote, claim, escs] = await Promise.all([
    d.query.jobEvents.findMany({ where: eq(jobEvents.jobId, job.id), orderBy: desc(jobEvents.createdAt) }),
    d.query.messages.findMany({ where: eq(messages.jobId, job.id), orderBy: asc(messages.createdAt) }),
    d.query.slaTimers.findMany({ where: and(eq(slaTimers.jobId, job.id), isNull(slaTimers.stoppedAt)) }),
    latestQuote(job.id),
    latestClaim(job.id),
    d.query.escalations.findMany({ where: eq(escalations.jobId, job.id), orderBy: asc(escalations.createdAt) }),
  ]);
  const lines = quote ? await quoteLinesOf(quote.id) : [];
  const catalogue = device?.productTypeId
    ? (await d.query.parts.findMany({ where: and(eq(partsT.productTypeId, device.productTypeId), eq(partsT.active, true)) }))
        .map((x) => ({ id: x.id, name: x.name, price: x.price, labourName: x.labourName, labourPrice: x.labourPrice, uses: 0 }))
    : [];
  // Long parts lists: the picker shows the most used parts first, so count how often each was quoted.
  if (catalogue.length > 10) {
    const used = await d.select({ name: quoteLinesT.description, n: count() }).from(quoteLinesT)
      .where(and(eq(quoteLinesT.kind, "part"), inArray(quoteLinesT.description, catalogue.map((c) => c.name)))).groupBy(quoteLinesT.description);
    const by = new Map(used.map((u) => [u.name, u.n]));
    for (const c of catalogue) c.uses = by.get(c.name) ?? 0;
  }
  // Technicians see the item and their own work only: no timeline or WhatsApp history.
  const techView = staff.role === "technician";
  const actorIds = [...new Set(events.map((e) => e.actorId).filter(Boolean) as string[])];
  const staffNames = new Map(
    (actorIds.length ? await d.query.users.findMany({ where: inArray(users.id, actorIds) }) : []).map((u) => [u.id, u.name.replace(/\s*\(.*\)$/, "")]),
  );
  const photos = events.flatMap((e) => e.fileKeys ?? []).filter((k) => !k.includes("/signature/"));
  const draftLines = quote && ["draft", "pending_approval", "sent"].includes(quote.state)
    ? lines.map((l) => ({ kind: l.kind, description: l.description, qty: l.qty, unitPrice: l.unitPrice }))
    : [];

  return (
    <div className="flex flex-col gap-4">
      <LiveRefresh />
      <Card className="flex flex-wrap items-center gap-3" style={{ padding: "12px 16px" }}>
        <div className="min-w-0 flex-1" style={{ minWidth: 220 }}>
          <div className="flex flex-wrap items-center gap-2">
            <b className="num h3">{job.number}</b>
            <StatusPill status={job.status} />
            {job.triagePath && <StatusPill tone="neutral" dot={false}>{PATH_LABEL[job.triagePath]}</StatusPill>}
            {job.quickFix && OPEN(job.status) && <StatusPill tone="warning">Client waiting</StatusPill>}
          </div>
          <div className="mt-1 body-sm font-semibold line-clamp-2" style={{ overflowWrap: "anywhere" }}>{brand?.name} {product?.name}{device?.model ? ` · ${device.model}` : ""}</div>
          <div className="body-sm muted" style={{ overflowWrap: "anywhere" }}>{client.name ?? client.phone}{tag ? <> · tag <span className="num" style={{ whiteSpace: "nowrap" }}>{tag.uid}</span></> : ""}</div>
        </div>
        {timers.map((t) => (
          <div key={t.id} className="flex items-center gap-2">
            <span className="body-sm subtle">{waitingLabel(t.waitingOn)}</span>
            <SlaTimer startedAt={t.startedAt} dueAt={t.dueAt} />
          </div>
        ))}
      </Card>

      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_340px] lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-5">
        <section className="flex min-w-0 flex-col gap-4">
          <Card>
            <dl className="kv">
              <dt>Problem</dt><dd>{job.reportedProblem || "—"}</dd>
              <dt>Condition</dt><dd>{job.condition || "—"}</dd>
              <dt>Accessories</dt><dd>{job.accessories?.length ? job.accessories.join(", ") : "None"}</dd>
              <dt>Serial</dt><dd className="num">{device?.serial || "—"}</dd>
              <dt>Purchased</dt><dd>{device?.purchaseDate || "—"} {job.underWarranty != null && `(${job.underWarranty ? "in warranty" : "out of warranty"})`}</dd>
              {job.findings && (<><dt>Findings</dt><dd>{job.findings}</dd></>)}
              {job.holdReason && job.status === "awaiting_parts" && (<><dt>Waiting for</dt><dd>{job.holdReason}, expected {job.expectedPartsDate}</dd></>)}
            </dl>
            {photos.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {photos.map((k, i) => (
                  <a key={i} href={fileUrl(k)} target="_blank" className="thumb" style={{ width: 84, height: 84 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={fileUrl(k)} alt="" style={{ width: 84, height: 84, objectFit: "cover" }} />
                  </a>
                ))}
              </div>
            )}
          </Card>

          {claim && !techView && (
            <Card>
              <span className="eyebrow">Warranty claim · {brand?.name} · after the repair</span>
              <p className="mt-1"><StatusPill tone={claim.state === "approved" ? "success" : claim.state === "rejected" ? "danger" : "info"}>{CLAIM_LABEL[claim.state] ?? claim.state}</StatusPill></p>
              {claim.reason && <p className="mt-2 body-sm"><b>Brand:</b> {claim.reason}</p>}
            </Card>
          )}

          {quote && lines.length > 0 && !techView && quote.state !== "pending_approval" && (
            <Card flush>
              <CardHeader title={quote.state === "draft" ? "Warranty parts · no charge to the client" : `Quote · ${quote.state.replace("_", " ")}`} action={quote.approvedTotal != null && <b className="num">{quote.approvedTotal} AED approved</b>} />
              <table className="t">
                <tbody>
                  {lines.map((l) => (
                    <tr key={l.id}>
                      <td>{l.description}</td>
                      <td className="subtle">{l.kind}</td>
                      <td className="num" style={{ textAlign: "end" }}>{l.qty * l.unitPrice}</td>
                      <td style={{ width: 90 }}>{l.accepted === true ? <StatusPill tone="success">Yes</StatusPill> : l.accepted === false ? <StatusPill tone="neutral">No</StatusPill> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}

          {!techView && <Card flush>
            <CardHeader title="Timeline" action={<span className="body-sm subtle">● = client sees it</span>} />
            <div className="list">
              {events.map((e) => (
                <div key={e.id} className="row" style={{ minHeight: 48 }}>
                  <span className="pill pill-plain" style={{ height: 22 }}>{e.type === "status" ? statusDef(e.toStatus as never)?.label ?? e.toStatus : e.type}</span>
                  <span className="row-main body-sm">
                    {e.clientVisible ? "● " : ""}{e.note ?? ""}
                    <span className="subtle"> · {e.actorType === "staff" ? staffNames.get(e.actorId ?? "") ?? "Staff" : e.actorType}</span>
                  </span>
                  <span className="tl-time">{fmtWhen(e.createdAt)}</span>
                </div>
              ))}
            </div>
          </Card>}

          {!techView && <Card flush>
            <CardHeader title={`WhatsApp messages (${msgs.length})`} action={<span className="body-sm subtle">Backup view if delivery lags</span>} />
            <div className="wa flex flex-col gap-2 p-3" style={{ maxHeight: 420, overflowY: "auto" }}>
              {msgs.map((m) => (
                <WaMessage key={m.id} out={m.direction === "out"} time={`${fmtWhen(m.createdAt)} · ${m.direction === "in" ? "received" : m.state}`} code={m.templateCode ?? undefined}>
                  <WaText text={maskCodes(m.body, m.templateCode)} />
                </WaMessage>
              ))}
              {msgs.length === 0 && <p className="body-sm muted p-2">No messages yet.</p>}
            </div>
          </Card>}
        </section>

        {/* Phones: what to do now comes first (canvas T2). Tablets: pinned on the right while the details scroll. */}
        <section className={techView ? "md:sticky md:top-[calc(76px+var(--sa-top))]" : "order-first md:sticky md:top-[calc(76px+var(--sa-top))] md:order-none"}>
          {["collected", "cancelled"].includes(job.status) && (
            <Card className="mb-4 flex flex-col gap-2">
              <span className="eyebrow">Job closed</span>
              <p className="body-sm muted">{job.status === "collected" ? "Handed back to the client with the collection code. Everything that happened is in the timeline." : "This job was cancelled."}</p>
            </Card>
          )}
          <ActionPanel
            jobId={job.id}
            number={job.number}
            status={job.status}
            role={staff.role}
            triagePath={job.triagePath}
            underWarranty={job.underWarranty}
            faultCovered={job.faultCovered}
            quickFix={!!job.quickFix}
            findings={job.findings}
            draftLines={draftLines}
            parts={catalogue}
            claim={claim ? { state: claim.state, reason: claim.reason } : null}
            amountDue={quote?.approvedTotal ?? null}
            escalations={escs.filter((e) => e.state === "open").map((e) => ({ id: e.id, note: e.note, reason: e.reason }))}
            answers={staff.role === "technician" ? escs.map((e) => { const [q, a] = (e.note ?? "").split("\n→ "); return { question: e.reason === "not_repairable" ? `Not repairable: ${q}` : q, answer: e.state === "resolved" ? a ?? "" : null }; }) : []}
            qaNote={job.status === "qa_failed" ? events.find((e) => e.toStatus === "qa_failed")?.note ?? null : null}
            repairParts={quote && ["draft", "approved", "partially_approved"].includes(quote.state) ? lines.filter((l) => quote.state === "draft" || l.accepted).map((l) => ({ description: l.description, qty: l.qty, kind: l.kind })) : []}
          />
        </section>
      </div>
    </div>
  );
}
