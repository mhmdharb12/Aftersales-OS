import { and, eq, sql } from "drizzle-orm";
import type { DB } from "./db";
import { counters } from "./db/schema";

/** URL-safe random token for client links and QR codes. */
export function publicToken(bytes = 12): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Atomically increments a counter (D1 serialises writes, so upsert + returning is safe). */
export async function nextCounter(db: DB, tenantId: string, scope: string): Promise<number> {
  const [row] = await db
    .insert(counters)
    .values({ tenantId, scope, value: 1 })
    .onConflictDoUpdate({ target: [counters.tenantId, counters.scope], set: { value: sql`${counters.value} + 1` } })
    .returning({ value: counters.value });
  return row.value;
}

/** WI001 / TS001, reset per branch per day. */
export async function nextQueueToken(db: DB, tenantId: string, branchCode: string, kind: "WI" | "TS", date: string) {
  const n = await nextCounter(db, tenantId, `${kind}:${branchCode}:${date}`);
  return `${kind}${String(n).padStart(3, "0")}`;
}

/** JOB-1001 onwards, per tenant. */
export async function nextJobNumber(db: DB, tenantId: string) {
  const n = await nextCounter(db, tenantId, "JOB");
  return `JOB-${1000 + n}`;
}

export { and, eq };
