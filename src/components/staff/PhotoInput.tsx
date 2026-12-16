"use client";
import { useRef, useState } from "react";
import { fileUrl } from "./fileUrl";
import { compressPhoto } from "@/lib/image/compress";

const toDataUrl = (b: Blob) => new Promise<string>((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result)); fr.readAsDataURL(b); });

/** Take or pick photos; uploads to R2 and returns keys (falls back to inline images if storage is off). */
export function PhotoInput({ value, onChange, kind = "photo", jobId, label = "Add photo", max = 6 }: {
  value: string[]; onChange: (keys: string[]) => void; kind?: "photo" | "invoice"; jobId?: string; label?: string; max?: number;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);
  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    setBad(false);
    const keys = [...value];
    for (const f of Array.from(list).slice(0, max - value.length)) {
      // About 100 KB per photo instead of the camera's several MB.
      const blob = await compressPhoto(f).catch(() => null);
      if (!blob) { setBad(true); continue; }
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
        <button key={k.slice(-40) + i} type="button" className="thumb relative" style={{ width: 64, height: 64 }} title="Remove" onClick={() => onChange(value.filter((_, j) => j !== i))}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fileUrl(k)} alt="" style={{ width: 64, height: 64, objectFit: "cover" }} />
        </button>
      ))}
      {value.length < max && (
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => ref.current?.click()}>
          {busy ? "Uploading…" : `+ ${label}`}
        </button>
      )}
      {bad && <span className="body-sm" style={{ color: "var(--danger)" }}>A photo couldn&apos;t be read. Try taking it again.</span>}
      <input ref={ref} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
    </div>
  );
}
