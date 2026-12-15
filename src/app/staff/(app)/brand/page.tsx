import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { brands, claims, jobEvents, slaTimers } from "@/lib/db/schema";
import { loadJob } from "@/lib/jobs/context";
import { fileUrl } from "@/lib/files";
import { fmtWhen } from "@/lib/time";
import { Card, CardHeader, SlaTimer, StatusPill } from "@/components/ui";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { Decide } from "./Decide";

export const metadata = { title: "Warranty claims" };

/** Brand principal's claims inbox (scenes 7-8). A brand user only ever sees its own brand's claims. */
export default async function Page({ searchParams }: { searchParams: Promise<{ claim?: string }> }) {
  const s = await requireStaff(["brand", "admin"]);
  const d = db();
  const tenantBrands = await d.query.brands.findMany({ where: eq(brands.tenantId, s.tenantId) });
  const brandIds = s.brandId ? [s.brandId] : tenantBrands.map((b) => b.id);
  const list = brandIds.length ? await d.query.claims.findMany({ where: inArray(claims.brandId, brandIds), orderBy: desc(claims.createdAt), limit: 100 }) : [];
  const timers = list.length ? await d.query.slaTimers.findMany({ where: and(inArray(slaTimers.claimId, list.map((c) => c.id))) }) : [];
  const ctxs = await Promise.all(list.map((c) => loadJob({ id: c.jobId })));
  const sp = await searchParams;
  const selId = sp.claim ?? list.find((c) => c.state === "sent")?.id ?? list[0]?.id;
  const sel = list.find((c) => c.id === selId);
  const selCtx = sel ? ctxs[list.indexOf(sel)] : null;
  const events = sel ? await d.query.jobEvents.findMany({ where: eq(jobEvents.jobId, sel.jobId), orderBy: desc(jobEvents.createdAt) }) : [];
  const photos = events.flatMap((e) => e.fileKeys ?? []).filter((k) => !k.includes("/signature/"));
  const brandName = s.brandId ? tenantBrands.find((b) => b.id === s.brandId)?.name : "All brands";
  const openTimer = (id: string) => timers.find((t) => t.claimId === id && !t.stoppedAt);

  return (
    <div className="flex flex-col gap-4">
      <LiveRefresh />
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h1 className="h3">Warranty claims · {brandName}</h1><span className="body-sm subtle">Only {brandName === "All brands" ? "your" : brandName} claims are visible</span></div>
      <div className="grid items-start gap-4 md:grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[300px_minmax(0,1fr)]">
        <Card flush className={sp.claim ? "hidden md:block" : ""}>
          <CardHeader title={`Claims (${list.length})`} />
          <div className="list">
            {list.length === 0 && <p className="row body-sm muted">No claims yet.</p>}
            {list.map((c, i) => {
              const t = openTimer(c.id);
              return (
                <Link key={c.id} href={`/staff/brand?claim=${c.id}`} className="row" style={{ textDecoration: "none", color: "inherit", background: c.id === selId ? "var(--surface-2)" : undefined }}>
                  <div className="row-main">
                    <b className="num">{ctxs[i]?.job.number}</b> <span className="body-sm">{ctxs[i]?.product?.name}</span>
                    <div className="body-sm subtle">{fmtWhen(c.createdAt)}</div>
                  </div>
                  {t && c.state === "sent" ? <SlaTimer startedAt={t.startedAt} dueAt={t.dueAt} /> : <StatusPill tone={c.state === "approved" ? "success" : c.state === "rejected" ? "danger" : "info"}>{c.state.replace("_", " ")}</StatusPill>}
                </Link>
              );
            })}
          </div>
        </Card>
        {sel && selCtx ? (
          <div className={`grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px] ${sp.claim ? "" : "hidden md:grid"}`}>
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="eyebrow">Claim · {selCtx.job.number}</span>
                  <h2 className="h3">{selCtx.brand?.name} {selCtx.product?.name}{selCtx.device?.model ? ` · ${selCtx.device.model}` : ""}</h2>
                </div>
                {openTimer(sel.id) && <SlaTimer startedAt={openTimer(sel.id)!.startedAt} dueAt={openTimer(sel.id)!.dueAt} />}
              </div>
              <dl className="kv mt-4">
                <dt>Purchased</dt><dd>{selCtx.device?.purchaseDate ?? "—"}</dd>
                <dt>Serial</dt><dd className="num">{selCtx.device?.serial ?? "—"}</dd>
                <dt>Reported</dt><dd>{selCtx.job.reportedProblem}</dd>
                <dt>Condition</dt><dd>{selCtx.job.condition ?? "—"}</dd>
                <dt>Repair</dt><dd>Done under warranty{selCtx.job.readyAt ? `, passed QA ${fmtWhen(selCtx.job.readyAt)}` : ""}</dd>
                <dt>Findings</dt><dd style={{ whiteSpace: "pre-line" }}>{sel.findings ?? selCtx.job.findings ?? "—"}</dd>
                {sel.reason && (<><dt>Decision note</dt><dd>{sel.reason}</dd></>)}
              </dl>
              {selCtx.device?.invoiceFileKey && <p className="mt-3 body-sm"><a href={fileUrl(selCtx.device.invoiceFileKey)} target="_blank">Open invoice</a></p>}
              {photos.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {photos.map((k, i) => (
                    <a key={i} href={fileUrl(k)} target="_blank" className="thumb" style={{ width: 96, height: 96 }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={fileUrl(k)} alt="" style={{ width: 96, height: 96, objectFit: "cover" }} />
                    </a>
                  ))}
                </div>
              )}
            </Card>
            <Card className="flex flex-col gap-3 lg:sticky lg:top-[calc(76px+var(--sa-top))]">
              <span className="eyebrow">Your decision</span>
              {sel.state === "sent" ? <Decide claimId={sel.id} jobId={sel.jobId} /> : <p className="body-sm muted">{sel.state === "needs_info" ? "Waiting for Jashanmal to answer your question." : `You ${sel.state} this claim ${sel.decidedAt ? fmtWhen(sel.decidedAt) : ""}.`}</p>}
            </Card>
          </div>
        ) : <Card><p className="muted">Select a claim.</p></Card>}
      </div>
    </div>
  );
}
