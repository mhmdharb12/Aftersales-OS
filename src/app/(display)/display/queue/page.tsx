import { and, desc, eq, inArray } from "drizzle-orm";
import { DisplayShell } from "@/components/shell/DisplayShell";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { CueOnChange, EnableSound } from "@/components/feedback/Cues";
import { TokenBadge } from "@/components/ui";
import { currentTenantId, db } from "@/lib/db";
import { bookings } from "@/lib/db/schema";
import { MINUTES_PER_CLIENT, waitingLine } from "@/lib/queue";
import { localDate } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Now serving" };

export default async function Page() {
  const t = currentTenantId();
  const called = await db().query.bookings.findMany({
    where: and(eq(bookings.tenantId, t), eq(bookings.serviceDate, localDate()), inArray(bookings.state, ["called", "serving"])),
    orderBy: desc(bookings.calledAt),
    limit: 3,
  });
  const line = await waitingLine(t);
  return (
    <DisplayShell tone="dark">
      <LiveRefresh intervalMs={2000} />
      {/* Every call or recall rings on the big screen. */}
      <CueOnChange value={called[0] ? `${called[0].id}:${called[0].calledAt?.getTime() ?? 0}` : null} kind="call" />
      <EnableSound />
      <div className="grid gap-8 md:grid-cols-[1.2fr_1fr] lg:gap-12">
        <section>
          <p className="eyebrow" style={{ color: "#bdbab3" }}>Now serving</p>
          {called.length === 0 ? <p className="mt-6 text-3xl opacity-70">Please wait to be called</p> : (
            <div className="mt-4 flex flex-col gap-5">
              {called.map((b, i) => (
                <div key={b.id} className="flex items-center gap-6" style={{ opacity: i === 0 ? 1 : 0.55 }}>
                  <TokenBadge token={b.token ?? ""} size="xl" />
                  <span className="text-3xl">Desk {i + 1}</span>
                </div>
              ))}
            </div>
          )}
        </section>
        <section>
          <p className="eyebrow" style={{ color: "#bdbab3" }}>Next</p>
          <ol className="mt-4 flex list-none flex-col gap-3 p-0">
            {line.slice(0, 6).map((b, i) => (
              <li key={b.id} className="flex items-center justify-between gap-4 text-2xl">
                <TokenBadge token={b.token ?? ""} />
                <span className="opacity-70">{b.kind === "time_slot" ? "Booked slot" : "Walk-in"} · ~{(i + 1) * MINUTES_PER_CLIENT} min</span>
              </li>
            ))}
            {line.length === 0 && <li className="text-2xl opacity-60">No one waiting</li>}
          </ol>
          <p className="mt-6 opacity-60">Booked a time? You&apos;re called first once you&apos;ve checked in.</p>
        </section>
      </div>
    </DisplayShell>
  );
}
