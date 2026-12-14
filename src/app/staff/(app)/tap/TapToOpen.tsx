"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { onTag, hasNativeNfc } from "@/lib/device/tag-reader";
import { resolveTag } from "./actions";

const noopSubscribe = () => () => {};

export function TapToOpen() {
  const router = useRouter();
  const [msg, setMsg] = useState("Hold the tag near the phone or the reader…");
  // Decided after mount so server and client HTML match (the server can't see the phone's NFC).
  const mode = useSyncExternalStore(
    noopSubscribe,
    () => (hasNativeNfc() ? "Phone NFC" : "USB reader / keyboard"),
    () => "",
  );
  useEffect(() => {
    return onTag(async (uid) => {
      setMsg(`Tag ${uid}…`);
      try {
        const r = await resolveTag(uid);
        if (r.jobId) router.push(`/staff/jobs/${r.jobId}`);
        else setMsg(`Tag ${uid} isn't paired with an open job. Pair it at check-in.`);
      } catch {
        setMsg(`Couldn't look up tag ${uid}. Check the connection and tap again.`);
      }
    });
  }, [router]);
  return (
    <div className="rounded-card bg-surface p-8 text-center">
      <p className="text-lg">{msg}</p>
      <p className="mt-2 text-xs text-muted">{mode}</p>
    </div>
  );
}
