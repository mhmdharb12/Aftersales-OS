"use client";
import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui";
import { QrScanner } from "@/components/staff/QrScanner";
import { openBooking } from "./actions";

/** Scan the client's QR token (or type it) to open their check-in (scene 3). */
export function AdvisorScan() {
  const router = useRouter();
  const [on, setOn] = useState(false);
  const [typed, setTyped] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const open = useCallback(
    (text: string) =>
      start(async () => {
        setErr(null);
        const r = await openBooking(text);
        if (r.ok) router.push(`/staff/advisor/checkin/${r.bookingId}`);
        else setErr(r.error);
      }),
    [router],
  );
  return (
    <div className="card flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="h3">Scan the client&apos;s QR</span>
        <Button variant={on ? "secondary" : "accent"} size="sm" onClick={() => setOn(!on)}>{on ? "Stop camera" : "Start camera"}</Button>
      </div>
      {on && <QrScanner onResult={open} />}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); open(typed); }}>
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="or type TS001 / WI001" aria-label="Token" className="num" />
        <Button type="submit" variant="secondary" disabled={pending || !typed}>Open</Button>
      </form>
      {err && <p className="body-sm" style={{ color: "var(--danger)" }}>{err}</p>}
    </div>
  );
}
