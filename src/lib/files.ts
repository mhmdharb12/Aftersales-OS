import "server-only";
import { currentTenantId, db, env } from "./db";
import { files } from "./db/schema";

type Kind = "photo" | "invoice" | "signature" | "quote_pdf" | "receipt_pdf" | "qr" | "other";

/**
 * Stores a data URL (signature, downscaled photo) in R2 and returns its key.
 * If R2 isn't bound, the data URL itself is returned and stored on the record, so the demo never blocks on storage.
 */
export async function saveDataUrl(dataUrl: string, opts: { kind: Kind; jobId?: string; by?: string }): Promise<string> {
  const m = /^data:([\w/+.-]+);base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error("Bad data URL");
  const bucket = env().FILES;
  if (!bucket) return dataUrl;
  const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
  const ext = m[1].split("/")[1]?.replace("jpeg", "jpg") ?? "bin";
  const tenantId = currentTenantId();
  const key = `${tenantId}/${opts.jobId ?? "misc"}/${opts.kind}/${crypto.randomUUID()}.${ext}`;
  try {
    await bucket.put(key, bytes, { httpMetadata: { contentType: m[1] } });
  } catch {
    return dataUrl;
  }
  await db().insert(files).values({ key, tenantId, jobId: opts.jobId, kind: opts.kind, contentType: m[1], size: bytes.length, uploadedBy: opts.by });
  return key;
}

/** Keys are either R2 keys or inline data URLs (fallback). */
export const fileUrl = (key: string) => (key.startsWith("data:") ? key : `/api/files/${key}`);
