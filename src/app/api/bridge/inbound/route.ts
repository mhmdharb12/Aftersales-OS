import { and, desc, eq, notInArray } from "drizzle-orm";
import { z } from "zod";
import { currentTenantId, db } from "@/lib/db";
import { clients, jobs, messages } from "@/lib/db/schema";
import { normalisePhone } from "@/lib/auth/otp";
import { bridgeAuthorized } from "@/lib/messaging/bridge-auth";
import { arriveByReply, isArrivalReply } from "@/lib/queue-arrival";

const Inbound = z.object({
  messages: z.array(z.object({ phone: z.string(), body: z.string(), externalId: z.string(), at: z.number().optional() })),
});

// Client replies from WhatsApp → shared inbox, matched to the client's open job by phone number.
export async function POST(req: Request) {
  if (!bridgeAuthorized(req)) return new Response("unauthorized", { status: 401 });
  const { messages: incoming } = Inbound.parse(await req.json());
  const d = db();
  const tenantId = currentTenantId();
  let stored = 0;
  for (const m of incoming) {
    const phone = normalisePhone(m.phone) ?? m.phone;
    const dup = await d.query.messages.findFirst({ where: eq(messages.externalId, m.externalId) });
    if (dup) continue;
    const client = await d.query.clients.findFirst({ where: and(eq(clients.tenantId, tenantId), eq(clients.phone, phone)) });
    const job = client
      ? await d.query.jobs.findFirst({
          where: and(eq(jobs.clientId, client.id), notInArray(jobs.status, ["collected", "cancelled"])),
          orderBy: desc(jobs.updatedAt),
        })
      : undefined;
    await d.insert(messages).values({
      tenantId,
      phone,
      clientId: client?.id,
      jobId: job?.id,
      direction: "in",
      body: m.body,
      channel: "beeper",
      state: "received",
      externalId: m.externalId,
      createdAt: m.at ? new Date(m.at) : undefined,
    });
    stored++;
    // "HERE" from a client booked for today checks them in, like scanning the entrance QR.
    if (isArrivalReply(m.body)) await arriveByReply(tenantId, phone);
  }
  return Response.json({ ok: true, stored });
}
