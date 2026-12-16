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
    // A message with an image (the token card) failed: send the text again without the image, once,
    // so the client still gets the booking details and the QR link. The failure stays listed for staff.
    if (!r.ok) {
      const m = await d.query.messages.findFirst({ where: eq(messages.id, r.id) });
      if (m?.mediaKey) {
        await d.insert(messages).values({
          tenantId: m.tenantId, clientId: m.clientId, jobId: m.jobId, phone: m.phone, direction: "out", templateCode: m.templateCode,
          body: m.body, channel: m.channel, state: "queued", sentBy: m.sentBy, error: `Resent without the image (${r.error ?? "image failed"})`,
        });
      }
    }
  }
  return Response.json({ ok: true });
}
