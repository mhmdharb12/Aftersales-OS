"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { onTag, hasNativeNfc } from "@/lib/device/tag-reader";
import { resolveTag } from "./actions";

export function TapToOpen() {
  const router = useRouter();
  const [msg, setMsg] = useState("Hold the tag near the phone or the reader…");
  useEffect(
    () =>
      onTag(async (uid) => {
        setMsg(`Tag ${uid}…`);
        const r = await resolveTag(uid);
        if (r.jobId) router.push(`/staff/jobs/${r.jobId}`);
        else setMsg(`Tag ${uid} isn't paired with an open job. Pair it at check-in.`);
      }),
    [router],
  );
  return (
    <div className="rounded-card bg-surface p-8 text-center">
      <p className="text-lg">{msg}</p>
      <p className="mt-2 text-xs text-muted">{hasNativeNfc() ? "Phone NFC" : "USB reader / keyboard"}</p>
    </div>
  );
}
