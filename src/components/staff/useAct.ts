"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cue, type Cue } from "@/lib/feedback/cue";

type Res = { ok: true } | { ok: false; error: string };

/** Runs a server action, shows its error (with the error sound), refreshes the screen on success (with `sound`, if given). */
export function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const act = (fn: () => Promise<Res>, after?: () => void, sound?: Cue) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) { cue("error"); return setError(r.error); }
      if (sound) cue(sound);
      after?.();
      router.refresh();
    });
  return { act, pending, error, setError };
}
