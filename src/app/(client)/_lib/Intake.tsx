"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Choice, Field, Input, OtpInput, PhoneInput, Segmented } from "@/components/ui";
import { bookSlot, getSlots, joinQueue, requestHomeVisit, sendCode } from "./actions";

export type BrandOpt = { id: string; name: string; products: { id: string; name: string; homeVisit: boolean }[] };
type Mode = "book" | "walkin" | "home";

/**
 * One form for every way a client starts: book a slot (scene 1), walk in (scene 2, entrance QR or kiosk),
 * or request a home visit (scene 17). Ends with a WhatsApp OTP unless this phone is already verified here.
 */
export function Intake({ mode: initial, brands, dates, kiosk = false, allowModes = true }: {
  mode: Mode; brands: BrandOpt[]; dates: { value: string; label: string }[]; kiosk?: boolean; allowModes?: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initial);
  const [brandId, setBrandId] = useState("");
  const [productTypeId, setProductTypeId] = useState("");
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(dates[0]?.value ?? "");
  const [slots, setSlots] = useState<{ start: number; label: string; free: number }[] | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  const [address, setAddress] = useState("");
  const [warranty, setWarranty] = useState<"yes" | "no" | "unsure">("unsure");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [normPhone, setNormPhone] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (mode !== "book" || !date) return;
    let alive = true;
    getSlots(date).then((s) => alive && setSlots(s));
    return () => { alive = false; };
  }, [mode, date]);

  const brand = brands.find((b) => b.id === brandId);
  const products = (brand?.products ?? []).filter((p) => (mode === "home" ? true : !p.homeVisit));

  const submit = (withCode?: string, phoneOverride?: string) =>
    start(async () => {
      setError(null);
      const base = { phone: phoneOverride ?? normPhone!, code: withCode, name, brandId: brandId || undefined, productTypeId: productTypeId || undefined, notes };
      const r =
        mode === "book" ? await bookSlot({ ...base, slotStart: slot! })
        : mode === "walkin" ? await joinQueue({ ...base, kiosk })
        : await requestHomeVisit({ ...base, brandId, address, preferredDate: date, underWarranty: warranty === "unsure" ? undefined : warranty === "yes" });
      if (!r.ok) {
        setError(r.error);
        if (!r.needCode) setNormPhone(null);
        return;
      }
      if ("token" in r && r.token && !kiosk) router.push(`/q/${r.token}`);
      else setDone(true);
    });

  const sendOtp = () =>
    start(async () => {
      setError(null);
      if (!name.trim()) return setError("Please enter your name.");
      if (mode === "book" && !slot) return setError("Please pick a time.");
      if (mode === "home" && (!brandId || !address.trim())) return setError("Please choose the brand and enter your address.");
      const r = await sendCode(phone, kiosk);
      if (!r.ok) return setError(r.error);
      if (r.verified) return submit(undefined, r.phone);
      setNormPhone(r.phone);
    });

  if (done) {
    return (
      <div className="flex flex-col items-center gap-4 py-10 text-center">
        <div className="h2">{mode === "home" ? "Request received" : "You're in the queue"}</div>
        <p className="muted">
          {mode === "home" ? "Our team will call you to confirm a time." : "Your token and QR code are on WhatsApp now. Show the QR code to the advisor when called."}
        </p>
        {kiosk && <Button size="xl" onClick={() => location.reload()}>Done</Button>}
      </div>
    );
  }

  // Step 2: code from WhatsApp.
  if (normPhone) {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h1 className="h2">Enter the code</h1>
          <p className="muted body-sm mt-1">We sent a 6-digit code to {normPhone} on WhatsApp.</p>
        </div>
        <OtpInput value={code} onChange={(v) => { setCode(v); if (v.length === 6) submit(v); }} autoFocus />
        {error && <p className="body-sm" style={{ color: "var(--danger)" }}>{error}</p>}
        <Button size="lg" block disabled={pending || code.length < 6} onClick={() => submit(code)}>{pending ? "Checking…" : "Confirm"}</Button>
        <Button variant="ghost" onClick={() => { setNormPhone(null); setCode(""); }}>Change number</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <span className="eyebrow">Jashanmal Service Center · Al Qusais</span>
        <h1 className="h2 mt-1">{mode === "book" ? "Book a visit" : mode === "walkin" ? "Join the queue" : "Request a home visit"}</h1>
      </div>
      {allowModes && (
        <Segmented<Mode>
          value={mode}
          onChange={setMode}
          options={[{ value: "book", label: "Book a time" }, { value: "walkin", label: "I'm here now" }, { value: "home", label: "Home visit" }]}
        />
      )}

      <Field label="Brand" htmlFor="brand">
        <select id="brand" className="input" value={brandId} onChange={(e) => { setBrandId(e.target.value); setProductTypeId(""); }}>
          <option value="">Choose a brand</option>
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </Field>
      {brand && (
        <Field label="Product">
          <div className="grid grid-cols-2 gap-2">
            {products.map((p) => (
              <Choice key={p.id} selected={productTypeId === p.id} onClick={() => setProductTypeId(p.id)} className="text-sm">{p.name}</Choice>
            ))}
          </div>
        </Field>
      )}
      <Field label="What's the problem?" htmlFor="notes" hint="Optional">
        <textarea id="notes" className="textarea" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. a wheel is broken" />
      </Field>

      {mode === "book" && (
        <>
          <Field label="Day">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {dates.map((d) => (
                <button key={d.value} type="button" className={`slot px-3 ${date === d.value ? "on" : ""}`} onClick={() => { setDate(d.value); setSlots(null); setSlot(null); }}>{d.label}</button>
              ))}
            </div>
          </Field>
          <Field label="Time">
            {!slots ? <p className="body-sm muted">Loading times…</p> : slots.length === 0 ? <p className="body-sm muted">No times left on this day.</p> : (
              <div className="grid grid-cols-4 gap-2">
                {slots.map((s) => (
                  <button key={s.start} type="button" disabled={s.free <= 0} className={`slot ${slot === s.start ? "on" : ""} ${s.free <= 0 ? "off" : ""}`} onClick={() => setSlot(s.start)}>{s.label}</button>
                ))}
              </div>
            )}
          </Field>
        </>
      )}

      {mode === "home" && (
        <>
          <Field label="Address" htmlFor="addr">
            <textarea id="addr" className="textarea" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Building, street, area, city" />
          </Field>
          <Field label="Preferred day">
            <select className="input" value={date} onChange={(e) => setDate(e.target.value)}>
              {dates.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </Field>
          <Field label="Is it under warranty?">
            <Segmented value={warranty} onChange={setWarranty} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }, { value: "unsure", label: "Not sure" }]} />
          </Field>
        </>
      )}

      <Field label="Your name" htmlFor="name">
        <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Full name" />
      </Field>
      <Field label="Mobile number (WhatsApp)" htmlFor="phone">
        <PhoneInput id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="50 123 4567" />
      </Field>
      {error && <p className="body-sm" style={{ color: "var(--danger)" }}>{error}</p>}
      <Button size={kiosk ? "xl" : "lg"} block disabled={pending} onClick={sendOtp}>
        {pending ? "Sending…" : mode === "book" ? "Book and get my token" : mode === "walkin" ? "Get my token" : "Send request"}
      </Button>
      <p className="body-sm subtle text-center">We&apos;ll send a code on WhatsApp. No password needed.</p>
    </div>
  );
}
