"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { onTag } from "@/lib/device/tag-reader";
import { resolveTag } from "@/app/staff/(app)/tap/actions";
import { cue } from "@/lib/feedback/cue";

/** Mounted on staff home screens: tapping a paired tag anywhere opens its job. */
export function TagListener() {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  useEffect(
    () =>
      onTag(async (uid) => {
        cue("scan");
        setOpening(true);
        setMsg(null);
        const r = await resolveTag(uid);
        if (r.jobId) router.push(`/staff/jobs/${r.jobId}`);
        else { cue("error"); setOpening(false); setMsg(`Tag ${uid} isn't linked to an open job.`); }
      }),
    [router],
  );
  if (opening) return <div className="tag-opening" role="status"><div><span className="spinner" /> Opening the job…</div></div>;
  if (!msg) return null;
  return (
    <div className="inset body-sm" role="status" style={{ background: "var(--warning-bg)" }}>
      {msg} <button className="btn btn-ghost btn-sm" onClick={() => setMsg(null)}>OK</button>
    </div>
  );
}
