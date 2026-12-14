import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/session";
import { loadJob } from "@/lib/jobs/context";
import { CounterQuote } from "./CounterQuote";

export const metadata = { title: "Counter quote" };

/** Paid quick fix (path C, quick): quote at the desk, client signs here, pays at the counter, fixed on the spot. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff(["advisor", "supervisor", "store_manager", "admin"]);
  const ctx = await loadJob({ id: (await params).id, tenantId: s.tenantId });
  if (!ctx) notFound();
  return <CounterQuote jobId={ctx.job.id} number={ctx.job.number} title={`${ctx.brand?.name ?? ""} ${ctx.product?.name ?? ""}`} client={ctx.client.name ?? ctx.client.phone} problem={ctx.job.reportedProblem ?? ""} />;
}
