import Link from "next/link";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { clients, jobEvents, jobs, messages, slaRules } from "@/lib/db/schema";
import { clientGroupOf } from "@/lib/domain/statuses";
import { isDemo } from "@/lib/sla/timers";
import { fmtWhen } from "@/lib/time";
import { ButtonLink, Card, ChatBubble, GroupProgress, SlaTimer, StatusPill } from "@/components/ui";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { maskPhone } from "@/lib/auth/otp";
import { Composer } from "./Composer";
import { maskCodes } from "@/lib/messaging/mask";

export const metadata = { title: "Shared inbox" };

/** All WhatsApp replies in one place, matched to the client and their open job (scene 10). */
export default async function Page({ searchParams }: { searchParams: Promise<{ phone?: string }> }) {
  const s = await requireStaff(["comms", "supervisor", "store_manager", "admin"]);
  const d = db();
  const recent = await d.query.messages.findMany({ where: and(eq(messages.tenantId, s.tenantId)), orderBy: desc(messages.createdAt), limit: 400 });
  // One conversation per phone; only show conversations where the client has written, plus the selected one.
  const convs = new Map<string, { phone: string; last: (typeof recent)[number]; lastIn?: (typeof recent)[number]; waiting: boolean }>();
  for (const m of recent) {
    const c = convs.get(m.phone) ?? { phone: m.phone, last: m, waiting: false };
    if (!convs.has(m.phone)) c.waiting = m.direction === "in";
    if (m.direction === "in" && !c.lastIn) c.lastIn = m;
    convs.set(m.phone, c);
  }
  const list = [...convs.values()].filter((c) => c.lastIn).sort((a, b) => Number(b.waiting) - Number(a.waiting) || b.last.createdAt.getTime() - a.last.createdAt.getTime());
  const sel = (await searchParams).phone ?? list[0]?.phone;
  const cs = list.length || sel ? await d.query.clients.findMany({ where: and(eq(clients.tenantId, s.tenantId), inArray(clients.phone, [...list.map((c) => c.phone), sel ?? ""])) }) : [];
  const nameOf = (p: string) => cs.find((c) => c.phone === p)?.name ?? maskPhone(p);
  const rule = await d.query.slaRules.findFirst({ where: and(eq(slaRules.tenantId, s.tenantId), eq(slaRules.waitingOn, "client_reply")) });
  const replyMin = (isDemo() ? rule?.demoMinutes : null) ?? rule?.durationMinutes ?? 15;

  const client = cs.find((c) => c.phone === sel);
  const thread = sel ? await d.query.messages.findMany({ where: and(eq(messages.tenantId, s.tenantId), eq(messages.phone, sel)), orderBy: asc(messages.createdAt), limit: 200 }) : [];
  const job = client ? await d.query.jobs.findFirst({ where: eq(jobs.clientId, client.id), orderBy: desc(jobs.updatedAt) }) : undefined;
  const notes = job ? await d.query.jobEvents.findMany({ where: and(eq(jobEvents.jobId, job.id), eq(jobEvents.type, "note")), orderBy: asc(jobEvents.createdAt) }) : [];
  const stream = [
    ...thread.map((m) => ({ at: m.createdAt, kind: m.direction === "in" ? ("in" as const) : ("out" as const), text: maskCodes(m.body, m.templateCode), meta: `${fmtWhen(m.createdAt)}${m.templateCode ? ` · ${m.templateCode}` : ""}${m.direction === "out" ? ` · ${m.state}` : ""}` })),
    ...notes.map((n) => ({ at: n.createdAt, kind: "note" as const, text: n.note ?? "", meta: fmtWhen(n.createdAt) })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr_340px]" style={{ minHeight: "70dvh" }}>
      <LiveRefresh intervalMs={2500} />
      <Card flush>
        <div className="card-hd"><span className="h3">Conversations</span></div>
        <div className="list">
          {list.length === 0 && <p className="row body-sm muted">No client replies yet.</p>}
          {list.map((c) => (
            <Link key={c.phone} href={`/staff/inbox?phone=${encodeURIComponent(c.phone)}`} className="row" style={{ textDecoration: "none", color: "inherit", background: c.phone === sel ? "var(--surface-2)" : undefined }}>
              <span className="avatar">{nameOf(c.phone).slice(0, 1)}</span>
              <div className="row-main">
                <div className="font-semibold">{nameOf(c.phone)}</div>
                <div className="body-sm subtle truncate">{maskCodes(c.last.body, c.last.templateCode)}</div>
              </div>
              {c.waiting && c.lastIn && <SlaTimer startedAt={c.lastIn.createdAt} dueAt={new Date(c.lastIn.createdAt.getTime() + replyMin * 60_000)} />}
            </Link>
          ))}
        </div>
      </Card>

      <Card flush className="flex flex-col">
        <div className="card-hd"><span className="h3">{sel ? nameOf(sel) : "Select a conversation"}</span>{sel && <span className="num body-sm subtle">{sel}</span>}</div>
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-4" style={{ maxHeight: "60dvh", background: "var(--surface-2)" }}>
          {stream.map((m, i) => (
            <ChatBubble key={i} kind={m.kind} meta={m.meta}>
              <span style={{ whiteSpace: "pre-line" }}>{m.text}</span>
            </ChatBubble>
          ))}
        </div>
        {sel && <Composer phone={sel} jobId={job?.id ?? null} />}
      </Card>

      <Card className="flex flex-col gap-3">
        {job ? (
          <>
            <span className="eyebrow">Open job</span>
            <div className="flex items-center justify-between"><b className="num h3">{job.number}</b><StatusPill status={job.status} /></div>
            <GroupProgress current={clientGroupOf(job.status)} />
            {job.reportedProblem && <p className="body-sm muted">{job.reportedProblem}</p>}
            <ButtonLink href={`/staff/jobs/${job.id}`} variant="secondary" block>Open job and timeline</ButtonLink>
          </>
        ) : <p className="body-sm muted">No job for this number yet.</p>}
      </Card>
    </div>
  );
}
