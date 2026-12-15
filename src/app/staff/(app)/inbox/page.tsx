import Link from "next/link";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { clients, jobEvents, jobs, messages, slaRules } from "@/lib/db/schema";
import { clientGroupOf } from "@/lib/domain/statuses";
import { isDemo } from "@/lib/sla/timers";
import { fmtWhen } from "@/lib/time";
import { ButtonLink, Card, ChatBubble, GroupProgress, SlaTimer, StatusPill, WaText } from "@/components/ui";
import { canAct } from "@/lib/domain/roles";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { maskPhone } from "@/lib/auth/otp";
import { Composer } from "./Composer";
import { ScrollEnd } from "./ScrollEnd";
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
  const picked = (await searchParams).phone;
  const sel = picked ?? list[0]?.phone;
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

  // Phones: the list, or one conversation when picked. Tablets: list + chat. Wide screens: + job panel (canvas I1).
  return (
    <div className="grid gap-4 md:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)_300px]" style={{ height: "calc(100dvh - 100px - var(--sa-top))", minHeight: 420 }}>
      <LiveRefresh intervalMs={2500} />
      <Card flush className={`${picked ? "hidden md:flex" : "flex"} min-h-0 flex-col`}>
        <div className="card-hd"><span className="h3">Conversations</span><span className="body-sm subtle">{list.filter((c) => c.waiting).length} waiting</span></div>
        <div className="list min-h-0 flex-1 overflow-y-auto">
          {list.length === 0 && <p className="row body-sm muted">No client replies yet.</p>}
          {list.map((c) => (
            <Link key={c.phone} href={`/staff/inbox?phone=${encodeURIComponent(c.phone)}`} className="row" style={{ textDecoration: "none", alignItems: "flex-start", background: c.phone === sel ? "var(--surface-2)" : undefined, boxShadow: c.phone === sel ? "inset 3px 0 0 var(--ink)" : undefined }}>
              <span className="avatar">{nameOf(c.phone).slice(0, 2).toUpperCase()}</span>
              <div className="row-main">
                <div className="font-semibold">{nameOf(c.phone)}</div>
                <div className="body-sm subtle truncate">{maskCodes(c.last.body, c.last.templateCode)}</div>
              </div>
              {c.waiting && c.lastIn && <SlaTimer startedAt={c.lastIn.createdAt} dueAt={new Date(c.lastIn.createdAt.getTime() + replyMin * 60_000)} />}
            </Link>
          ))}
        </div>
      </Card>

      <Card flush className={`${picked ? "flex" : "hidden md:flex"} min-h-0 flex-col`}>
        <div className="card-hd">
          <div className="min-w-0">
            <div className="h3 truncate">{sel ? nameOf(sel) : "Select a conversation"}</div>
            {sel && <div className="num body-sm subtle">{maskPhone(sel)}</div>}
          </div>
          {job && (
            <Link href={`/staff/jobs/${job.id}`} className="flex items-center gap-2 xl:hidden" style={{ textDecoration: "none" }}>
              <b className="num body-sm">{job.number}</b><StatusPill status={job.status} />
            </Link>
          )}
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4" style={{ background: "var(--canvas)" }}>
          {stream.map((m, i) => (
            <ChatBubble key={i} kind={m.kind} meta={m.meta}>
              <WaText text={m.text} />
            </ChatBubble>
          ))}
          <ScrollEnd count={stream.length} phone={sel} />
        </div>
        {sel && (canAct(s.role, "inbox")
          ? <Composer phone={sel} jobId={job?.id ?? null} />
          : <p className="inset body-sm m-3"><b>View only.</b> Replies come from the comms team.</p>)}
      </Card>

      <Card className="hidden flex-col gap-3 xl:flex">
        {job ? (
          <>
            <span className="eyebrow">Open job</span>
            <div className="flex items-center justify-between"><b className="num h3">{job.number}</b><StatusPill status={job.status} /></div>
            <GroupProgress current={clientGroupOf(job.status)} />
            {job.reportedProblem && <p className="body-sm muted">{job.reportedProblem}</p>}
            <span className="flex-1" />
            <ButtonLink href={`/staff/jobs/${job.id}`} variant="secondary" block>Open job</ButtonLink>
          </>
        ) : <p className="body-sm muted">No job for this number yet.</p>}
      </Card>
    </div>
  );
}
