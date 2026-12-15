import { desc, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { payments } from "@/lib/db/schema";
import { getClient, getStaff } from "@/lib/auth/session";
import { loadJob } from "@/lib/jobs/context";
import { latestQuote, quoteLinesOf } from "@/lib/jobs/workflow";
import { fileUrl } from "@/lib/files";
import { fmtDateTime } from "@/lib/time";
import { Wordmark } from "@/components/ui";
import { PrintButton } from "./PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Document" };

/**
 * Printable signed quote and payment receipt ("Save as PDF" from the browser).
 * Server-side PDF files can replace this later without changing the links in messages.
 */
export default async function Page({ params }: { params: Promise<{ kind: string; token: string }> }) {
  const { kind, token } = await params;
  if (kind !== "quote" && kind !== "receipt") notFound();
  const ctx = await loadJob({ publicToken: token });
  if (!ctx) notFound();
  const [staff, client] = await Promise.all([getStaff(), getClient()]);
  if (!staff && client?.clientId !== ctx.job.clientId) redirect(`/verify?next=${encodeURIComponent(`/doc/${kind}/${token}`)}`);
  const q = await latestQuote(ctx.job.id);
  const lines = q ? await quoteLinesOf(q.id) : [];
  const pay = await db().query.payments.findFirst({ where: eq(payments.jobId, ctx.job.id), orderBy: desc(payments.createdAt) });
  const shown = kind === "receipt" ? lines.filter((l) => l.accepted) : lines;
  const sum = shown.reduce((a, l) => a + l.qty * l.unitPrice, 0);

  return (
    <main className="mx-auto max-w-2xl bg-white p-8 print:p-0" style={{ color: "#141414" }}>
      <div className="flex items-start justify-between border-b border-line pb-6">
        <Wordmark sub={`Service Center · ${ctx.branch.name}`} height={20} />
        <div className="text-right body-sm">
          <div className="h3">{kind === "quote" ? "Repair quote" : "Payment receipt"}</div>
          <div className="num">{ctx.job.number}</div>
          <div className="subtle">{fmtDateTime(kind === "receipt" && pay?.paidAt ? pay.paidAt : (q?.respondedAt ?? q?.sentAt ?? new Date()))}</div>
        </div>
      </div>
      <dl className="kv my-6">
        <dt>Client</dt><dd>{ctx.client.name} · {ctx.client.phone}</dd>
        <dt>Item</dt><dd>{ctx.brand?.name} {ctx.product?.name} {ctx.device?.model ?? ""}</dd>
        {ctx.device?.serial && (<><dt>Serial</dt><dd className="num">{ctx.device.serial}</dd></>)}
      </dl>
      <table className="t" style={{ border: "1px solid var(--line)", borderRadius: 10 }}>
        <thead><tr><th>Item</th><th>Type</th>{kind === "quote" && <th>Approved</th>}<th style={{ textAlign: "end" }}>AED</th></tr></thead>
        <tbody>
          {shown.map((l) => (
            <tr key={l.id}>
              <td>{l.description}{l.qty > 1 ? ` × ${l.qty}` : ""}</td>
              <td className="subtle">{l.kind}</td>
              {kind === "quote" && <td>{l.accepted === true ? "Yes" : l.accepted === false ? "No" : "—"}</td>}
              <td className="num" style={{ textAlign: "end" }}>{l.qty * l.unitPrice}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 flex justify-end gap-6 font-semibold">
        <span>{kind === "receipt" ? "Paid" : "Approved total"}</span>
        <span className="num">{kind === "receipt" ? (pay?.amount ?? 0) : (q?.approvedTotal ?? sum)} AED</span>
      </div>
      {kind === "receipt" && pay && <p className="mt-2 body-sm subtle text-right">{pay.method === "link" ? "Paid online" : "Paid at the counter"} · ref {pay.providerRef ?? pay.id.slice(0, 8)}</p>}
      {kind === "quote" && q?.signatureKey && (
        <div className="mt-8">
          <p className="body-sm subtle">Signed by the client {q.respondedAt ? fmtDateTime(q.respondedAt) : ""}{q.signerIp ? ` · IP ${q.signerIp}` : ""}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fileUrl(q.signatureKey)} alt="Client signature" style={{ height: 90, marginTop: 8 }} />
        </div>
      )}
      <PrintButton />
    </main>
  );
}
