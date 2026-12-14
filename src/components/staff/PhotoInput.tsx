"use client";
import { useRef, useState } from "react";
import { fileUrl } from "./fileUrl";

/** Downscales a camera photo to a ~1000px JPEG (fast on demo Wi-Fi). */
async function downscale(file: File, max = 1000): Promise<Blob> {
  const img = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * s);
  c.height = Math.round(img.height * s);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.8));
}
const toDataUrl = (b: Blob) => new Promise<string>((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result)); fr.readAsDataURL(b); });

/** Take or pick photos; uploads to R2 and returns keys (falls back to inline images if storage is off). */
export function PhotoInput({ value, onChange, kind = "photo", jobId, label = "Add photo", max = 6 }: {
  value: string[]; onChange: (keys: string[]) => void; kind?: "photo" | "invoice"; jobId?: string; label?: string; max?: number;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    const keys = [...value];
    for (const f of Array.from(list).slice(0, max - value.length)) {
      const blob = await downscale(f).catch(() => f);
      const form = new FormData();
      form.set("file", new File([blob], "photo.jpg", { type: "image/jpeg" }));
      form.set("kind", kind);
      if (jobId) form.set("jobId", jobId);
      const r = await fetch("/api/files/upload", { method: "POST", body: form }).catch(() => null);
      if (r?.ok) keys.push(((await r.json()) as { key: string }).key);
      else keys.push(await toDataUrl(blob));
    }
    onChange(keys);
    setBusy(false);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {value.map((k, i) => (
        <button key={k.slice(-40) + i} type="button" className="thumb relative" style={{ width: 72, height: 72 }} title="Remove" onClick={() => onChange(value.filter((_, j) => j !== i))}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fileUrl(k)} alt="" style={{ width: 72, height: 72, objectFit: "cover" }} />
        </button>
      ))}
      {value.length < max && (
        <button type="button" className="btn btn-secondary" style={{ height: 72 }} disabled={busy} onClick={() => ref.current?.click()}>
          {busy ? "Uploading…" : `+ ${label}`}
        </button>
      )}
      <input ref={ref} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
    </div>
  );
}
