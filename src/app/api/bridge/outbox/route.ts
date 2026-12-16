import { and, asc, eq, isNull, lte, or, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { messages } from "@/lib/db/schema";
import { bridgeAuthorized } from "@/lib/messaging/bridge-auth";

// The bridge polls this, sends each message through Beeper, then POSTs /api/bridge/ack.
export async function GET(req: Request) {
  if (!bridgeAuthorized(req)) return new Response("unauthorized", { status: 401 });
  const d = db();
  const now = new Date();
  const batch = await d.query.messages.findMany({
    where: and(
      eq(messages.direction, "out"),
      eq(messages.channel, "beeper"),
      or(
        and(eq(messages.state, "queued"), or(isNull(messages.notBefore), lte(messages.notBefore, now))),
        // Handed to the bridge but never acknowledged (the bridge restarted mid-send): hand out again.
        and(eq(messages.state, "sending"), lte(messages.sendingAt, new Date(now.getTime() - 3 * 60_000))),
      ),
    ),
    orderBy: asc(messages.createdAt),
    limit: 20,
  });
  if (batch.length) {
    await d.update(messages).set({ state: "sending", sendingAt: now }).where(inArray(messages.id, batch.map((m) => m.id)));
  }
  return Response.json({
    // mediaUrl: an image to send with the text (the bridge downloads it and attaches it).
    messages: batch.map((m) => ({
      id: m.id, phone: m.phone, body: m.body, mediaKey: m.mediaKey,
      mediaUrl: m.mediaKey?.startsWith("card:") ? `${new URL(req.url).origin}/api/card/${m.mediaKey.slice(5)}` : null,
    })),
  });
}
