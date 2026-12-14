import { env } from "@/lib/db";
import { getClient, getStaff } from "@/lib/auth/session";

// Serves photos, signatures and PDFs from R2 to signed-in staff or clients.
// TODO(demo day 2): check that a client only reads files of their own jobs.
export async function GET(_req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  if (!(await getStaff()) && !(await getClient())) return new Response("unauthorized", { status: 401 });
  const key = (await ctx.params).key.join("/");
  if (!env().FILES) return new Response("file storage not enabled", { status: 503 });
  const obj = await env().FILES.get(key);
  if (!obj) return new Response("not found", { status: 404 });
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  headers.set("cache-control", "private, max-age=3600");
  return new Response(obj.body, { headers });
}
