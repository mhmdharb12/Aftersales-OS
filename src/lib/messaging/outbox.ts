import "server-only";
import { and, eq } from "drizzle-orm";
import { db, env } from "../db";
import { messages, messageTemplates, tenants } from "../db/schema";
import { render } from "./templates";

type Enqueue = {
  tenantId: string;
  phone: string;
  clientId?: string;
  jobId?: string;
  notBefore?: Date;
  language?: string;
  /** Image sent with the text, e.g. "card:<booking public token>" for the token card. */
  mediaKey?: string;
} & ({ templateCode: string; vars?: Record<string, string | number | undefined>; body?: never } | { body: string; templateCode?: never; vars?: never });

/**
 * Every outbound WhatsApp message goes through here into the outbox.
 * The channel adapter then delivers it: the Beeper bridge pulls from /api/bridge/outbox (demo),
 * or a WABA sender pushes it (production). Nothing in the app talks to a channel directly.
 */
export async function enqueueMessage(m: Enqueue) {
  const d = db();
  let body = m.body ?? "";
  if (m.templateCode) {
    const lang = m.language ?? "en";
    const tpl =
      (await d.query.messageTemplates.findFirst({
        where: and(eq(messageTemplates.tenantId, m.tenantId), eq(messageTemplates.code, m.templateCode), eq(messageTemplates.language, lang)),
      })) ??
      (await d.query.messageTemplates.findFirst({
        where: and(eq(messageTemplates.tenantId, m.tenantId), eq(messageTemplates.code, m.templateCode), eq(messageTemplates.language, "en")),
      }));
    if (!tpl) throw new Error(`Template ${m.templateCode} not found`);
    const tenant = await d.query.tenants.findFirst({ where: eq(tenants.id, m.tenantId) });
    body = render(tpl.body, { tenant: tenant?.name, ...m.vars });
  }
  const [row] = await d
    .insert(messages)
    .values({
      tenantId: m.tenantId,
      phone: m.phone,
      clientId: m.clientId,
      jobId: m.jobId,
      direction: "out",
      templateCode: m.templateCode,
      body,
      channel: (env().MESSAGING_CHANNEL as string) === "waba" ? "waba" : "beeper",
      notBefore: m.notBefore,
      mediaKey: m.mediaKey,
    })
    .returning();
  return row;
}
