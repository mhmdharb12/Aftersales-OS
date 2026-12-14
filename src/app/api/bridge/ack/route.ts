import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { messages } from "@/lib/db/schema";
import { bridgeAuthorized } from "@/lib/messaging/bridge-auth";

const Ack = z.object({
  results: z.array(
    z.object({ id: z.string(), ok: z.boolean(), externalId: z.string().optional(), error: z.string().optional() }),
  ),
});

export async function POST(req: Request) {
  if (!bridgeAuthorized(req)) return new Response("unauthorized", { status: 401 });
  const { results } = Ack.parse(await req.json());
  const d = db();
  for (const r of results) {
    await d
      .update(messages)
      .set(r.ok ? { state: "sent", externalId: r.externalId } : { state: "failed", error: r.error })
      .where(eq(messages.id, r.id));
  }
  return Response.json({ ok: true });
}
