"use client";
import { useRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "./cn";

export function Field({ label, hint, htmlFor, children }: { label: ReactNode; hint?: ReactNode; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label className="label" htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

export function Input({ className, size, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & { size?: "md" | "lg" }) {
  return <input className={cn("input", size === "lg" && "input-lg", className)} {...rest} />;
}

/** Phone input with fixed country prefix; digits stay LTR in RTL layouts. */
export function PhoneInput({ prefix = "+971", ...rest }: InputHTMLAttributes<HTMLInputElement> & { prefix?: string }) {
  return (
    <div className="input-group" dir="ltr">
      <span>{prefix}</span>
      <input className="input num" inputMode="tel" autoComplete="tel-national" {...rest} />
    </div>
  );
}

/** 6-digit code (login OTP, collection OTP, staff PIN with length=4). */
export function OtpInput({ value, onChange, length = 6, mask = false, autoFocus }: { value: string; onChange: (v: string) => void; length?: number; mask?: boolean; autoFocus?: boolean }) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");
  const set = (i: number, d: string) => {
    const next = (value.slice(0, i) + d + value.slice(i + 1)).slice(0, length);
    onChange(next.replace(/\D/g, ""));
    if (d && i < length - 1) refs.current[i + 1]?.focus();
  };
  return (
    <div className="otp" dir="ltr" role="group" aria-label="One-time code">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          className={cn(i === Math.min(value.length, length - 1) && "on")}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          type={mask ? "password" : "text"}
          maxLength={1}
          value={d}
          autoFocus={autoFocus && i === 0}
          aria-label={`Digit ${i + 1}`}
          onChange={(e) => set(i, e.target.value.replace(/\D/g, "").slice(-1))}
          onKeyDown={(e) => { if (e.key === "Backspace" && !d && i > 0) refs.current[i - 1]?.focus(); }}
          onPaste={(e) => { const p = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length); if (p) { e.preventDefault(); onChange(p); } }}
        />
      ))}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, className }: { options: Array<{ value: T; label: ReactNode }>; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cn("seg", className)} role="group">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Selectable tile (product type, triage answers, role picker). */
export function Choice({ selected, onClick, children, className }: { selected?: boolean; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" className={cn("choice", selected && "on", className)} aria-pressed={selected} onClick={onClick}>
      {children}
    </button>
  );
}
