import { sql } from "drizzle-orm";
import { db, env } from "@/lib/db";

export async function GET() {
  try {
    const [row] = await db().all<{ tenants: number; brands: number }>(
      sql`select (select count(*) from tenants) as tenants, (select count(*) from brands) as brands`,
    );
    return Response.json({ ok: true, db: row, channel: env().MESSAGING_CHANNEL, demo: env().DEMO_MODE === "true" });
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
