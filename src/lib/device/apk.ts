import { env } from "@/lib/db";

/** Streams an Android app uploaded to R2 by the "Android apps" workflow. Public: all data stays behind sign-in. */
export async function apkResponse(key: "staff" | "tablet") {
  const name = `jashanmal-${key}-app.apk`;
  const obj = env().FILES ? await env().FILES.get(`public/${name}`) : null;
  if (!obj) return new Response("This app hasn't been built yet.", { status: 404 });
  return new Response(obj.body, {
    headers: {
      "content-type": "application/vnd.android.package-archive",
      "content-disposition": `attachment; filename="${name}"`,
      "content-length": String(obj.size),
      // The Next.js layer drops Content-Length (it streams the file in chunks), so the in-app
      // updater reads the size from this header to show its progress.
      "x-apk-size": String(obj.size),
      "cache-control": "no-store",
    },
  });
}
