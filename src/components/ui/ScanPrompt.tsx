import type { ReactNode } from "react";
import { cn } from "./cn";

export const NfcIcon = (p: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={p.size ?? 24} height={p.size ?? 24} fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
    <path d="M8.5 8.5a5 5 0 0 1 0 7M12 6a8.5 8.5 0 0 1 0 12M15.5 3.5a12 12 0 0 1 0 17" />
  </svg>
);

/**
 * "Tap the tag" / "Scan the QR" prompt. Pair with:
 *  - Android staff app: native NFC (Capacitor plugin) resolves the tag UID.
 *  - Tablets: the USB-C reader types the UID like a keyboard; keep a focused,
 *    visually hidden input inside `children` to receive it.
 */
export function ScanPrompt({ title, hint, success, icon, children, className }: { title: ReactNode; hint?: ReactNode; success?: boolean; icon?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("scan", success && "ok", className)} role="status" aria-live="polite">
      {!success && <div className="scan-ring">{icon ?? <NfcIcon size={52} />}</div>}
      <div className="h3">{title}</div>
      {hint && <div className="body-sm muted">{hint}</div>}
      {children}
    </div>
  );
}
