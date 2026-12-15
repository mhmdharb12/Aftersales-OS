"use client";
import { useRef } from "react";

/**
 * Hidden way out of a kiosk screen: press and hold the logo for 3 seconds to open the tablet setup
 * (/device), where staff pick another screen. Clients tapping the logo see nothing happen.
 * The logo is an image: the image itself ignores touches (no Android long-press menu or drag,
 * which used to cancel the hold), and the wrapper catches both pointer and touch events.
 */
export function HoldToExit({ children }: { children: React.ReactNode }) {
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = () => {
    if (t.current) return;
    t.current = setTimeout(() => { t.current = null; location.assign("/device?change=1"); }, 3000);
  };
  const stop = () => { if (t.current) clearTimeout(t.current); t.current = null; };
  return (
    <span className="hold-exit" onPointerDown={start} onPointerUp={stop} onPointerCancel={stop} onTouchStart={start} onTouchEnd={stop}
      onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}>
      {children}
    </span>
  );
}
