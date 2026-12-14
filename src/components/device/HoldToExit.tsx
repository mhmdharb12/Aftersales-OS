"use client";
import { useRef } from "react";
import { useRouter } from "next/navigation";

/**
 * Hidden way out of a kiosk screen: press and hold the logo for 3 seconds to open the tablet setup
 * (/device), where staff pick another screen. Clients tapping the logo see nothing happen.
 */
export function HoldToExit({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = () => { t.current = setTimeout(() => router.push("/device?change=1"), 3000); };
  const stop = () => { if (t.current) clearTimeout(t.current); };
  return (
    <span onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()} style={{ userSelect: "none", WebkitUserSelect: "none", touchAction: "none" }}>
      {children}
    </span>
  );
}
