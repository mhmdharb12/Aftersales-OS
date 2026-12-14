"use client";
import { useEffect, useRef } from "react";

/** Finger/stylus signature. Calls onChange with a PNG data URL (or null when cleared). */
export function SignaturePad({ onChange, height = 140, clearLabel = "Clear" }: { onChange: (png: string | null) => void; height?: number; clearLabel?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const dirty = useRef(false);

  useEffect(() => {
    const c = ref.current!;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio;
    c.height = height * ratio;
    const ctx = c.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.strokeStyle = getComputedStyle(c).getPropertyValue("--ink") || "#141414";
  }, [height]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };

  return (
    <div className="sig" style={{ height }}>
      <canvas
        ref={ref}
        style={{ width: "100%", height, touchAction: "none", position: "relative", zIndex: 1 }}
        aria-label="Signature pad"
        onPointerDown={(e) => { drawing.current = true; const ctx = e.currentTarget.getContext("2d")!; const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (!drawing.current) return; const ctx = e.currentTarget.getContext("2d")!; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); dirty.current = true; }}
        onPointerUp={(e) => { drawing.current = false; if (dirty.current) onChange(e.currentTarget.toDataURL("image/png")); }}
      />
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        style={{ position: "absolute", insetInlineEnd: 6, top: 6, zIndex: 2 }}
        onClick={() => { const c = ref.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); dirty.current = false; onChange(null); }}
      >
        {clearLabel}
      </button>
    </div>
  );
}
