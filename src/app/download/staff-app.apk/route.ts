import { env } from "@/lib/db";

// Public download of the staff Android app (a thin shell; all data stays behind staff login).
// Uploaded to R2 by the "Staff Android APK" workflow. Open this URL on the phone to install.
export async function GET() {
  const obj = env().FILES ? await env().FILES.get("public/jashanmal-staff-app.apk") : null;
  if (!obj) return new Response("The staff app hasn't been built yet.", { status: 404 });
  return new Response(obj.body, {
    headers: {
      "content-type": "application/vnd.android.package-archive",
      "content-disposition": 'attachment; filename="jashanmal-staff-app.apk"',
      "content-length": String(obj.size),
      "cache-control": "no-store",
    },
  });
}
