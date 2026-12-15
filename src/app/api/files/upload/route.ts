import { currentTenantId, db, env } from "@/lib/db";
import { files } from "@/lib/db/schema";
import { getStaff } from "@/lib/auth/session";

const KINDS = ["photo", "invoice", "signature", "quote_pdf", "receipt_pdf", "qr", "other"] as const;
const MAX = 15 * 1024 * 1024;

// Staff upload (multipart: file, kind, jobId?). Returns the R2 key to store on the record.
export async function POST(req: Request) {
  const staff = await getStaff();
  if (!staff) return new Response("unauthorized", { status: 401 });
  if (!env().FILES) return Response.json({ error: "File storage (R2) is not enabled yet" }, { status: 503 });
  const form = await req.formData();
  const file = form.get("file");
  const kind = String(form.get("kind") ?? "photo") as (typeof KINDS)[number];
  const jobId = (form.get("jobId") as string | null) || undefined;
  if (!(file instanceof File) || file.size > MAX || !KINDS.includes(kind)) {
    return Response.json({ error: "invalid upload" }, { status: 400 });
  }
  const tenantId = currentTenantId();
  const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
  const key = `${tenantId}/${jobId ?? "misc"}/${kind}/${crypto.randomUUID()}.${ext}`;
  // A buffer has a known length (a raw stream is refused by R2 in local dev).
  await env().FILES.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type || "application/octet-stream" } });
  await db().insert(files).values({ key, tenantId, jobId, kind, contentType: file.type, size: file.size, uploadedBy: staff.userId });
  return Response.json({ key, url: `/api/files/${key}` });
}
