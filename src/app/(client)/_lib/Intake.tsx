"use client";
import { cue } from "@/lib/feedback/cue";
import { titleCase } from "@/lib/text/name";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Choice, Field, Input, OtpInput, PhoneInput, Segmented } from "@/components/ui";
import { bookSlot, confirmCode, getSlots, joinQueue, requestHomeVisit, sendCode, type IntakeItem, type IntakeProfile } from "./actions";

export type BrandOpt = { id: string; name: string; warrantyMonths?: number; products: { id: string; name: string; homeVisit: boolean }[] };
type Mode = "book" | "walkin" | "home";

const fmtDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function WarrantyPill({ it }: { it: IntakeItem }) {
  if (it.inWarranty === null) return <span className="pill pill-plain" style={{ height: 22 }}>No warranty info</span>;
  return it.inWarranty
    ? <span className="pill" data-tone="success" style={{ height: 22 }}>Under warranty until {fmtDate(it.until!)}</span>
    : <span className="pill" data-tone="warning" style={{ height: 22 }}>Warranty ended {fmtDate(it.until!)}</span>;
}

/**
 * One form for every way a client starts: book a slot (scene 1), walk in (scene 2, entrance QR or kiosk),
 * or request a home visit (scene 17). Phone number and WhatsApp code come first, so the client can then
 * pick one of their own registered items, with its warranty already worked out.
 */
export function Intake({ mode: initial, brands, dates, kiosk = false, allowModes = true }: {
  mode: Mode; brands: BrandOpt[]; dates: { value: string; label: string }[]; kiosk?: boolean; allowModes?: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initial);
  const [phone, setPhone] = useState("");
  const [normPhone, setNormPhone] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [me, setMe] = useState<IntakeProfile | null>(null);
  const [name, setName] = useState("");
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [other, setOther] = useState(false);
  const [brandId, setBrandId] = useState("");
  const [productTypeId, setProductTypeId] = useState("");
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(dates[0]?.value ?? "");
  const [slots, setSlots] = useState<{ start: number; label: string; free: number }[] | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  const [address, setAddress] = useState("");
  const [warranty, setWarranty] = useState<"yes" | "no" | "unsure">("unsure");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const [step, setStep] = useState(1);

  useEffect(() => {
    if (mode !== "book" || !date || !me) return;
    let alive = true;
    getSlots(date).then((s) => alive && setSlots(s));
    return () => { alive = false; };
  }, [mode, date, me]);

  const brand = brands.find((b) => b.id === brandId);
  const products = (brand?.products ?? []).filter((p) => (mode === "home" ? true : !p.homeVisit));
  const picked = me?.items.find((i) => i.id === deviceId) ?? null;

  const signedIn = (p: IntakeProfile) => {
    setMe(p);
    setName(p.name);
    setNormPhone(null);
    setCode("");
    // With nothing on file, go straight to choosing the brand.
    if (!p.items.length) setOther(true);
  };

  const sendOtp = () =>
    start(async () => {
      setError(null);
      const r = await sendCode(phone, kiosk);
      if (!r.ok) { cue("error"); return setError(r.error); }
      if (r.verified) return signedIn(r.profile);
      setNormPhone(r.phone);
    });

  const confirm = (v: string) =>
    start(async () => {
      setError(null);
      const r = await confirmCode(normPhone!, v, kiosk);
      if (!r.ok) { cue("error"); return setError(r.error); }
      signedIn(r.profile);
    });

  const submit = () =>
    start(async () => {
      setError(null);
      const item = picked ? { deviceId: picked.id } : { brandId: brandId || undefined, productTypeId: productTypeId || undefined };
      const base = { phone: me!.phone, ticket: me!.ticket, name, notes, ...item };
      const r =
        mode === "book" ? await bookSlot({ ...base, slotStart: slot! })
        : mode === "walkin" ? await joinQueue({ ...base, kiosk })
        : await requestHomeVisit({ ...base, address, preferredDate: date, underWarranty: picked?.inWarranty ?? (warranty === "unsure" ? undefined : warranty === "yes") });
      if (!r.ok) {
        cue("error");
        setError(r.error);
        if (r.needCode) { setMe(null); setStep(1); }
        return;
      }
      cue("done");
      if ("token" in r && r.token && !kiosk) router.push(`/q/${r.token}`);
      else setDone(true);
    });

  // Kiosk: go back to a fresh form by itself, so the next client never sees the last one's screen.
  useEffect(() => {
    if (!done || !kiosk) return;
    const t = setTimeout(() => location.reload(), 15000);
    return () => clearTimeout(t);
  }, [done, kiosk]);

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

  const title = mode === "book" ? "Book a service visit" : mode === "walkin" ? "Join the queue" : "Request a home visit";
  const steps = ["Your number", "Your item", ...(mode === "book" ? ["Day and time"] : mode === "home" ? ["Address"] : [])];
  const at = me ? step : 0;
  const last = at === steps.length - 1;
  const progress = (
    <div className="flex items-center gap-3" aria-label={`Step ${at + 1} of ${steps.length}`}>
      <div className="grid flex-1 gap-1" style={{ gridTemplateColumns: `repeat(${steps.length}, 1fr)` }}>
        {steps.map((l, i) => <i key={l} style={{ display: "block", height: 4, borderRadius: 2, background: i <= at ? "var(--ink)" : "var(--line)" }} />)}
      </div>
      <span className="body-sm muted whitespace-nowrap">{at + 1}/{steps.length} · {steps[at]}</span>
    </div>
  );
  const header = (
    <div>
      <span className="eyebrow">Service center · Al Qusais</span>
      <h1 className="h2 mt-1">{title}</h1>
    </div>
  );

  // Step 1: phone number, then the code from WhatsApp.
  if (!me) {
    return (
      <div className="flex flex-col gap-5">
        {header}
        {allowModes && !normPhone && (
          <Segmented<Mode>
            value={mode}
            onChange={(m) => { setMode(m); setError(null); }}
            className="w-full [&>button]:flex-1 [&>button]:justify-center"
            options={[{ value: "walkin", label: "Walk-in" }, { value: "book", label: "Time slot" }, { value: "home", label: "Home visit" }]}
          />
        )}
        {progress}
        {!normPhone ? (
          <>
            <Field label="Mobile number (WhatsApp)" htmlFor="phone">
              <PhoneInput id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="50 123 4567" autoFocus={!kiosk} enterKeyHint="send"
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (!pending) sendOtp(); } }} />
            </Field>
            <p className="body-sm subtle">We&apos;ll send a code on WhatsApp. Then you&apos;ll see the items you bought from us and their warranty.</p>
          </>
        ) : (
          <>
            <p className="muted body-sm">We sent a 6-digit code to {normPhone} on WhatsApp.</p>
            <OtpInput value={code} onChange={(v) => { setCode(v); if (v.length === 6) confirm(v); }} autoFocus />
          </>
        )}
        <div className="wizard-foot" style={kiosk ? { background: "var(--surface)" } : undefined}>
          {error && <p className="body-sm order-first basis-full" style={{ color: "var(--danger)" }}>{error}</p>}
          {normPhone && <Button variant="secondary" size="lg" onClick={() => { setNormPhone(null); setCode(""); setError(null); }}>Change number</Button>}
          {!normPhone
            ? <Button size="lg" className="flex-1" disabled={pending} onClick={sendOtp}>{pending ? "Sending…" : "Send code"}</Button>
            : <Button size="lg" className="flex-1" disabled={pending || code.length < 6} onClick={() => confirm(code)}>{pending ? "Checking…" : "Confirm"}</Button>}
        </div>
      </div>
    );
  }

  const check = (): string | null => {
    if (steps[at] === "Your item") {
      if (!name.trim()) return "Please enter your name.";
      if (!picked && !other && me.items.length) return "Pick your item, or choose Something else.";
      if (!picked && mode !== "walkin" && !brandId) return "Please choose the brand.";
    }
    if (steps[at] === "Day and time" && !slot) return "Please pick a time.";
    if (steps[at] === "Address" && !address.trim()) return "Please enter your address.";
    return null;
  };
  const go = (to: number) => { setError(null); setStep(to); window.scrollTo({ top: 0 }); };
  // Back to the number screen (on the kiosk: a clean start for the next person).
  const startOver = () => { if (kiosk) { location.reload(); return; } setMe(null); setStep(1); setError(null); setDeviceId(null); setOther(false); };
  const next = () => { const e = check(); if (e) return setError(e); if (last) submit(); else go(at + 1); };

  // Booked for today and now at the door: one tap to check in.
  if (mode === "walkin" && me.today) {
    return (
      <div className="flex flex-col gap-5">
        {header}
        <div className="card flex flex-col gap-2">
          <span className="eyebrow">Welcome back{me.name ? `, ${me.name.split(" ")[0]}` : ""}</span>
          <div className="h3">You have a visit booked today</div>
          <p className="muted body-sm">Token {me.today.label}. Tap below and we&apos;ll put you in the queue.</p>
        </div>
        <div className="wizard-foot" style={kiosk ? { background: "var(--surface)" } : undefined}>
          {error && <p className="body-sm order-first basis-full" style={{ color: "var(--danger)" }}>{error}</p>}
          <Button variant="secondary" size="lg" onClick={startOver}>{kiosk ? "Cancel" : "Back"}</Button>
          <Button size="lg" className="flex-1" disabled={pending} onClick={submit}>{pending ? "Checking in…" : "I'm here"}</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {header}
      {progress}

      {steps[at] === "Your item" && (
        <>
          {me.name ? <p className="body-sm muted">Hi {me.name.split(" ")[0]}, which item needs service?</p> : (
            <Field label="Your name" htmlFor="name">
              <Input id="name" value={name} onChange={(e) => setName(titleCase(e.target.value))} autoCapitalize="words" autoComplete="name" placeholder="Full name" />
            </Field>
          )}
          {me.items.length > 0 && (
            <div className="flex flex-col gap-2" role="radiogroup" aria-label="Your items">
              {me.items.map((it) => (
                <button key={it.id} type="button" role="radio" aria-checked={deviceId === it.id} className={`choice item-choice ${deviceId === it.id ? "on" : ""}`}
                  onClick={() => { setDeviceId(it.id); setOther(false); }}>
                  <span className="font-semibold" style={{ overflowWrap: "anywhere" }}>{it.label}</span>
                  {it.serial && <span className="body-sm muted num">Serial {it.serial}</span>}
                  <WarrantyPill it={it} />
                </button>
              ))}
              <button type="button" role="radio" aria-checked={other} className={`choice item-choice ${other ? "on" : ""}`} onClick={() => { setOther(true); setDeviceId(null); }}>
                <span className="font-semibold">Something else</span>
                <span className="body-sm muted">An item that isn&apos;t listed here</span>
              </button>
            </div>
          )}
          {other && (
            <>
              <Field label="Brand" htmlFor="brand" hint={mode === "walkin" ? "Not sure? You can skip this." : undefined}>
                <select id="brand" className="input" value={brandId} onChange={(e) => { setBrandId(e.target.value); setProductTypeId(""); }}>
                  <option value="">Choose a brand</option>
                  {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </Field>
              {brand && (
                <Field label="Product">
                  <div className={`grid gap-2 ${kiosk ? "grid-cols-2 md:grid-cols-3" : "grid-cols-2"}`}>
                    {products.map((p) => (
                      <Choice key={p.id} selected={productTypeId === p.id} onClick={() => setProductTypeId(p.id)} className="text-sm">{p.name}</Choice>
                    ))}
                  </div>
                </Field>
              )}
            </>
          )}
          <Field label="What's the problem?" htmlFor="notes" hint="Optional">
            <textarea id="notes" className="textarea" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. a wheel is broken" />
          </Field>
        </>
      )}
      {steps[at] === "Day and time" && (
        <>
          <Field label="Day">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {dates.map((d) => {
                const [dow, ...rest] = d.label.split(" ");
                return (
                  <button key={d.value} type="button" className={`slot flex-col px-3 ${date === d.value ? "on" : ""}`} style={{ minWidth: 60, minHeight: 56, gap: 2 }} onClick={() => { setDate(d.value); setSlots(null); setSlot(null); }}>
                    <span className="body-sm" style={{ fontWeight: 500 }}>{dow}</span><span>{rest.join(" ")}</span>
                  </button>
                );
              })}
            </div>
          </Field>
          <Field label="Time">
            {!slots ? <p className="body-sm muted">Loading times…</p> : slots.length === 0 ? <p className="body-sm muted">No times left on this day.</p> : (
              <div className="grid grid-cols-3 gap-2 md:grid-cols-4">
                {slots.map((s) => (
                  <button key={s.start} type="button" disabled={s.free <= 0} className={`slot ${slot === s.start ? "on" : ""} ${s.free <= 0 ? "off" : ""}`} onClick={() => setSlot(s.start)}>{s.label}</button>
                ))}
              </div>
            )}
          </Field>
        </>
      )}

      {steps[at] === "Address" && (
        <>
          <Field label="Address" htmlFor="addr">
            <textarea id="addr" className="textarea" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Building, street, area, city" />
          </Field>
          <Field label="Preferred day">
            <select className="input" value={date} onChange={(e) => setDate(e.target.value)}>
              {dates.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </Field>
          {!picked && (
            <Field label="Is it under warranty?">
              <Segmented value={warranty} onChange={setWarranty} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }, { value: "unsure", label: "Not sure" }]} />
            </Field>
          )}
        </>
      )}

      <div className="wizard-foot" style={kiosk ? { background: "var(--surface)" } : undefined}>
        {error && <p className="body-sm order-first basis-full" style={{ color: "var(--danger)" }}>{error}</p>}
        {mode === "book" && slot && last && <p className="body-sm muted order-first basis-full text-center">{dates.find((d) => d.value === date)?.label} · {slots?.find((s) => s.start === slot)?.label}{picked ? ` · ${picked.label}` : brand ? ` · ${brand.name}` : ""}</p>}
        {at > 1 ? <Button variant="secondary" size="lg" onClick={() => go(at - 1)}>Back</Button>
          : <Button variant="secondary" size="lg" onClick={startOver}>{kiosk ? "Cancel" : "Back"}</Button>}
        <Button size="lg" className="flex-1" disabled={pending} onClick={next}>
          {!last ? "Continue" : pending ? "Sending…" : mode === "book" ? "Book and get my token" : mode === "walkin" ? "Get my token" : "Send request"}
        </Button>
      </div>
    </div>
  );
}
