// Cloudflare Worker entry. OpenNext builds the Next.js app into .open-next/worker.js;
// this file wraps it so the same Worker also runs the cron schedule.
// @ts-expect-error: generated at build time by `opennextjs-cloudflare build`
import handler from "./.open-next/worker.js";

export default {
  fetch: handler.fetch,

  async scheduled(event: ScheduledController, env: CloudflareEnv, ctx: ExecutionContext) {
    // Route the tick through the app so all scheduling logic lives in src/lib/scheduler.
    const req = new Request("https://internal/api/cron/tick", {
      method: "POST",
      headers: { "x-cron-secret": env.AUTH_SECRET ?? "", "x-cron": event.cron },
    });
    const res: Response = await handler.fetch(req, env, ctx);
    if (!res.ok) console.error("cron tick failed", res.status, await res.text());
    else console.log("cron tick", await res.text());
  },
} satisfies ExportedHandler<CloudflareEnv>;
