"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

type Res = { ok: true } | { ok: false; error: string };

/** Runs a server action, shows its error, refreshes the screen on success. */
export function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const act = (fn: () => Promise<Res>, after?: () => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) return setError(r.error);
      after?.();
      router.refresh();
    });
  return { act, pending, error, setError };
}
