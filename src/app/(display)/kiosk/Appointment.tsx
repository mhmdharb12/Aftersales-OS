"use client";
import { useCallback, useEffect, useState } from "react";
import { Button, Icon } from "@/components/ui";
import { QrScanner } from "@/components/staff/QrScanner";
import { cue } from "@/lib/feedback/cue";
import { kioskCheckIn, type KioskCheckIn } from "@/app/(client)/_lib/actions";

/**
 * Kiosk: "Have an appointment?" A time-slot client shows the QR code from their WhatsApp card to
 * the tablet's front camera and joins the queue, without typing anything.
 */
export function Appointment() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<KioskCheckIn | null>(null);
  const close = useCallback(() => { setOpen(false); setRes(null); setBusy(false); }, []);

  const onScan = useCallback(async (text: string) => {
    if (busy || res) return;
    setBusy(true);
    cue("scan");
    const r = await kioskCheckIn(text).catch(() => ({ ok: false as const, error: "Something went wrong. Please ask at the service desk." }));
    cue(r.ok ? "success" : "error");
    setRes(r);
    setBusy(false);
  }, [busy, res]);

  // Back to the start screen on its own, ready for the next person.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(close, res ? (res.ok ? 10_000 : 15_000) : 90_000);
    return () => clearTimeout(t);
  }, [open, res, close]);

  return (
    <>
      <button type="button" className="appt-cta" onClick={() => setOpen(true)}>
        <span className="appt-cta-icon" aria-hidden><Icon name="qr" size={24} /></span>
        <span className="min-w-0 text-start">
          <span className="block font-semibold">Have an appointment?</span>
          <span className="block body-sm muted">Tap here and show the QR code from your WhatsApp message.</span>
        </span>
      </button>
      {open && (
        <div className="dialog-backdrop" role="dialog" aria-modal="true" aria-labelledby="appt-title">
          <div className="dialog appt-dialog">
            {!res ? (
              <>
                <div id="appt-title" className="h2">Show your QR code</div>
                <p className="body muted">Open the WhatsApp message with your appointment token and hold the QR code up to this camera.</p>
                <div className="w-full" style={{ maxWidth: "min(100%, 56vh)" }}><QrScanner facing="user" onResult={onScan} active={!res} /></div>
                {busy && <p className="body-sm muted">Checking…</p>}
                <Button size="lg" block variant="secondary" onClick={close}>Cancel</Button>
              </>
            ) : res.ok ? (
              <>
                <div className="body muted">{res.already ? "You're already checked in" : `Welcome${res.name ? `, ${res.name}` : ""}! You're checked in`}</div>
                <div className="appt-token num">{res.token}</div>
                <p className="body">Please take a seat. We&apos;ll call your token on the screen and on WhatsApp.</p>
                <Button size="xl" block onClick={close}>Done</Button>
              </>
            ) : (
              <>
                {res.token && <div className="appt-token num muted">{res.token}</div>}
                <p className="body">{res.error}</p>
                <div className="grid w-full gap-2">
                  <Button size="lg" block onClick={() => setRes(null)}>Scan again</Button>
                  <Button size="lg" block variant="secondary" onClick={close}>Close</Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
