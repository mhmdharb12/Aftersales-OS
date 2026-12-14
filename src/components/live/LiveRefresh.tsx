"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** Drop into any live screen (queue board, workshop board, tracking page). Re-renders server data on change. */
export function LiveRefresh({ intervalMs = 3000 }: { intervalMs?: number }) {
  const router = useRouter();
  const last = useRef<number | null>(null);
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch("/api/live", { cache: "no-store" });
        const { v } = (await r.json()) as { v: number };
        if (last.current !== null && v !== last.current) router.refresh();
        last.current = v;
      } catch {
        /* offline: try again next tick */
      }
    };
    tick();
    const id = setInterval(() => alive && document.visibilityState === "visible" && tick(), intervalMs);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [intervalMs, router]);
  return null;
}
