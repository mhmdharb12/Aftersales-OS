"use client";
import { useEffect, useRef } from "react";

/** Keeps the chat scrolled to the newest message: on open, and whenever a new one arrives. */
export function ScrollEnd({ count, phone }: { count: number; phone?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [count, phone]);
  return <div ref={ref} aria-hidden />;
}
