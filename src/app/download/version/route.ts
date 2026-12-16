import { env } from "@/lib/db";

// Latest Android app build on the site (written by the "Android apps" workflow after both APKs are up).
// The apps compare it with their own build number and offer a one-tap update.
export async function GET() {
  const obj = env().FILES ? await env().FILES.get("public/app-version.json") : null;
  const build = obj ? Number(((await obj.json()) as { build?: number }).build ?? 0) : 0;
  return Response.json({ build }, { headers: { "cache-control": "no-store" } });
}
