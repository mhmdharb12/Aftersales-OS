import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { bookings } from "@/lib/db/schema";
import { MINUTES_PER_CLIENT, waitingLine } from "@/lib/queue";
import { localDate } from "@/lib/time";

export type TvState = {
  called: { token: string; desk: number }[];
  next: { token: string; label: string }[];
  waiting: number;
  /** Changes whenever a token is called or recalled: the TV plays the chime. */
  callKey: string;
};

/** What the TV queue screen shows: up to 3 called tokens and the next 6 in line. */
export async function tvState(tenantId: string): Promise<TvState> {
  const [called, line] = await Promise.all([
    db().query.bookings.findMany({
      where: and(eq(bookings.tenantId, tenantId), eq(bookings.serviceDate, localDate()), inArray(bookings.state, ["called", "serving"])),
      orderBy: desc(bookings.calledAt),
      limit: 3,
    }),
    waitingLine(tenantId),
  ]);
  return {
    called: called.map((b, i) => ({ token: b.token ?? "", desk: i + 1 })),
    next: line.slice(0, 6).map((b, i) => ({ token: b.token ?? "", label: `${b.kind === "time_slot" ? "Booked slot" : "Walk-in"} · ~${(i + 1) * MINUTES_PER_CLIENT} min` })),
    waiting: line.length,
    callKey: called[0] ? `${called[0].id}:${called[0].calledAt?.getTime() ?? 0}` : "",
  };
}
