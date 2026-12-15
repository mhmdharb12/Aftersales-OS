import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

/** Conversations whose latest message is from the client: the unread count on the staff messages button. */
export async function waitingConversations(tenantId: string): Promise<number> {
  const r = await db().get<{ n: number }>(sql`
    SELECT COUNT(*) AS n FROM messages m
    WHERE m.tenant_id = ${tenantId} AND m.direction = 'in'
      AND m.created_at = (SELECT MAX(created_at) FROM messages x WHERE x.tenant_id = m.tenant_id AND x.phone = m.phone)`);
  return Number(r?.n ?? 0);
}
