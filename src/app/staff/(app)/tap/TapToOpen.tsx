"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { onTag, hasNativeNfc } from "@/lib/device/tag-reader";
import { resolveTag } from "./actions";
import { cue } from "@/lib/feedback/cue";

const noopSubscribe = () => () => {};

export function TapToOpen() {
  const router = useRouter();
  const [msg, setMsg] = useState("Hold the tag near the phone or the reader…");
  // Decided after mount so server and client HTML match (the server can't see the phone's NFC).
  const [lastScan, setLastScan] = useState("");
  const mode = useSyncExternalStore(
    noopSubscribe,
    () => (hasNativeNfc() ? "Phone NFC and USB reader" : "USB reader"),
    () => "",
  );
  useEffect(() => {
    return onTag(async (uid, scan) => {
      setLastScan(`${scan.source === "nfc" ? "Phone NFC" : "USB reader"} sent: ${scan.raw}`);
      cue("scan");
      setMsg(`Opening the job for tag ${uid}…`);
      try {
        const r = await resolveTag(uid);
        if (r.jobId) router.push(`/staff/jobs/${r.jobId}`);
        else { cue("error"); setMsg(`Tag ${uid} isn't paired with an open job. Pair it at check-in.`); }
      } catch {
        cue("error");
        setMsg(`Couldn't look up tag ${uid}. Check the connection and tap again.`);
      }
    });
  }, [router]);
  return (
    <div className="rounded-card bg-surface p-8 text-center">
      {/* Keeps keyboard focus inside the page so a USB reader's keystrokes arrive (no on-screen keyboard). */}
      <input aria-hidden tabIndex={-1} inputMode="none" readOnly autoFocus className="sr-only" />
      <p className="text-lg">{msg}</p>
      <p className="mt-2 text-xs text-muted">{mode}</p>
      {lastScan && <p className="mt-1 font-mono text-xs text-muted">{lastScan}</p>}
    </div>
  );
}
