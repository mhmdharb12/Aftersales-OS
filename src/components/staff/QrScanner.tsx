"use client";
import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";

type Detector = { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> };

/**
 * Camera QR scanner for the advisor tablet (scene 3). Uses the built-in BarcodeDetector where the
 * browser has one, otherwise decodes frames with jsQR. Calls onResult once per distinct code.
 */
export function QrScanner({ onResult, active = true, facing = "environment" }: { onResult: (text: string) => void; active?: boolean; facing?: "environment" | "user" }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState<string | null>(() =>
    typeof navigator !== "undefined" && !navigator.mediaDevices ? "Camera not available on this device. Type the token below." : null,
  );
  const last = useRef("");

  useEffect(() => {
    if (!active) return;
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const BD = (globalThis as { BarcodeDetector?: new (o: object) => Detector }).BarcodeDetector;
    const detector = BD ? new BD({ formats: ["qr_code"] }) : null;

    const found = (text: string) => {
      if (text && text !== last.current) {
        last.current = text;
        onResult(text);
      }
    };
    const tick = async () => {
      if (stopped) return;
      const v = video.current;
      if (v && v.readyState >= 2) {
        try {
          if (detector) {
            const r = await detector.detect(v);
            if (r[0]) found(r[0].rawValue);
          } else {
            canvas.width = v.videoWidth;
            canvas.height = v.videoHeight;
            ctx.drawImage(v, 0, 0);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const r = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
            if (r) found(r.data);
          }
        } catch { /* keep scanning */ }
      }
      raf = window.setTimeout(tick, 200) as unknown as number;
    };
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: { ideal: facing } }, audio: false })
      .then((s) => {
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          video.current.play().catch(() => {});
        }
        tick();
      })
      .catch(() => setErr("Camera not available. Allow camera access, or type the token below."));
    return () => {
      stopped = true;
      clearTimeout(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [active, onResult, facing]);

  return (
    <div className="viewfinder" style={{ aspectRatio: "4 / 3" }}>
      {/* The front camera shows a mirror image, like a mirror, so people can aim their phone. */}
      <video ref={video} playsInline muted style={{ width: "100%", height: "100%", objectFit: "cover", transform: facing === "user" ? "scaleX(-1)" : undefined }} />
      {err && <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white">{err}</p>}
    </div>
  );
}
