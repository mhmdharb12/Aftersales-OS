import { env } from "@/lib/db";
import { timingSafeEqual } from "@/lib/auth/crypto";
import { slaTick } from "@/lib/sla/tick";
import { arrivalPings } from "@/lib/queue-arrival";

// Called by the Worker's scheduled() handler (see worker.ts) once a minute.
export async function POST(req: Request) {
  const got = req.headers.get("x-cron-secret") ?? "";
  if (!env().AUTH_SECRET || !timingSafeEqual(got, env().AUTH_SECRET)) return new Response("forbidden", { status: 403 });
  return Response.json({ ...(await slaTick()), arrivalPings: await arrivalPings() });
}
