"use client";
import { titleCase } from "@/lib/text/name";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DoneDialog, type Done } from "@/components/ui/Dialog";
import { Button, Card, Choice, Field, Icon, Input, PhoneInput, ScanPrompt, SignaturePad, StatusPill, TokenBadge } from "@/components/ui";
import { PhotoInput } from "@/components/staff/PhotoInput";
import { onTag } from "@/lib/device/tag-reader";
import { cue } from "@/lib/feedback/cue";
import type { BrandOpt } from "@/app/(client)/_lib/Intake";
import { localDate } from "@/lib/time";
import { checkIn, checkTag } from "../../actions";

const ACCESSORIES = ["Charger / cable", "Original box", "Strap", "Cover / bag", "Lock key", "Detachable parts"];
type Tri = "yes" | "no" | "unsure" | null;

const PATHS = {
  B: { tone: "info", name: "Warranty", title: "Workshop, line manager confirms cover", text: "The technician inspects. If the line manager confirms the fault is covered, the repair is free and starts at once. The brand claim is filed after the repair." },
  C: { tone: "warning", name: "Paid repair", title: "Quote, approve, pay, repair", text: "The technician inspects and lists the parts. The client approves the quote on their phone and pays before the repair starts." },
} as const;

/** Last day of cover: purchase date plus the warranty length. */
function warrantyEnd(purchase: string, months: number) {
  const d = new Date(`${purchase}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}
const fmtDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const YEARS = [1, 2, 3, 5, 10];

const STEPS = ["Client", "Device", "Warranty", "Condition", "Sign + tag"] as const;

function Q({ n, title, help, value, set, opts, enabled }: { n: number; title: string; help: string; value: Tri; set: (v: Tri) => void; opts: [Tri, string][]; enabled: boolean }) {
  return (
    <div className="card flex flex-col gap-3" style={{ opacity: enabled ? 1 : 0.4, padding: 16 }}>
      <div className="flex items-baseline gap-3">
        <span className="num font-bold subtle">{n}</span>
        <div><div className="h3">{title}</div><div className="body-sm muted">{help}</div></div>
      </div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${opts.length}, minmax(0, 1fr))` }}>
        {opts.map(([v, l]) => <Choice key={String(v)} selected={value === v} onClick={() => enabled && set(v)} className="justify-center">{l}</Choice>)}
      </div>
    </div>
  );
}

export type DeviceOpt = {
  id: string; brandId: string; productTypeId: string | null; model: string; serial: string; purchaseDate: string;
  warrantyMonths: number | null; invoiceNumber: string | null; invoiceFileKey: string | null; registered: boolean;
};

export function CheckInForm({ brands, booking, client, device = null }: {
  brands: BrandOpt[];
  device?: DeviceOpt | null;
  booking: { id: string; token: string | null; brandId: string | null; productTypeId: string | null; notes: string | null } | null;
  client: { id: string; name: string; phone: string; email: string } | null;
}) {
  const router = useRouter();
  const [name, setName] = useState(client?.name ?? "");
  const [email, setEmail] = useState(client?.email ?? "");
  const [phone, setPhone] = useState("");
  const [brandId, setBrandId] = useState(device?.brandId ?? booking?.brandId ?? "");
  const [productTypeId, setProductTypeId] = useState(device?.productTypeId ?? booking?.productTypeId ?? "");
  const [model, setModel] = useState(device?.model ?? "");
  const [serial, setSerial] = useState(device?.serial ?? "");
  const [purchaseDate, setPurchaseDate] = useState(device?.purchaseDate ?? "");
  const [invoiceKeys, setInvoiceKeys] = useState<string[]>([]);
  const [problem, setProblem] = useState(booking?.notes ?? "");
  const [accessories, setAccessories] = useState<string[]>([]);
  const [condition, setCondition] = useState("");
  const [photoKeys, setPhotoKeys] = useState<string[]>([]);
  const [signature, setSignature] = useState<string | null>(null);
  const [years, setYears] = useState<number | null>(device?.warrantyMonths ? Math.max(1, Math.round(device.warrantyMonths / 12)) : null);
  const [noProof, setNoProof] = useState(false);
  const [c, setC] = useState<Tri>(null);
  const [q, setQ] = useState<Tri>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [tagError, setTagError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [step, setStep] = useState(0);
  const [done, setDone] = useState<Done | null>(null);
  const [maxStep, setMaxStep] = useState(0);

  const brand = brands.find((b) => b.id === brandId);
  // Under warranty is worked out from the purchase date and the warranty length (brand default unless the invoice says otherwise).
  const brandYears = Math.max(1, Math.round((brand?.warrantyMonths ?? 24) / 12));
  const months = (years ?? brandYears) * 12;
  const until = purchaseDate ? warrantyEnd(purchaseDate, months) : null;
  const w: Tri = noProof ? "no" : until ? (until >= localDate() ? "yes" : "no") : null;

  // Path from the warranty answers: under warranty and covered (or unsure) = warranty; otherwise paid.
  const path = useMemo<keyof typeof PATHS | null>(() => {
    if (w === "no" || c === "no") return "C";
    if (w === "yes" && (c === "yes" || c === "unsure")) return "B";
    return null;
  }, [w, c]);

  // Check each tapped tag at once: a tag that is still on an open job is refused before the job is created.
  const tryTag = (raw: string) =>
    checkTag(raw).then((r) => {
      // Distinct sounds: free tag (ready) vs tag still on another job (low double buzz).
      if (r.ok) { cue("success"); setUid(r.uid); setTagError(null); }
      else { cue("used"); setUid(null); setTagError(r.error); }
    });
  // Listen for the tag (USB reader on the tablet, or phone NFC) on the last step until a free tag is read.
  useEffect(() => (step === 4 && !uid ? onTag((u) => { void tryTag(u); }) : undefined), [step, uid]);

  const submit = () =>
    start(async () => {
      setError(null);
      if (!signature) return setError("Ask the client to sign the check-in terms.");
      if (!uid) return setError("Tap a blank tag on the reader.");
      const r = await checkIn({
        bookingId: booking?.id, clientId: client?.id, phone: client ? undefined : phone, email,
        deviceId: device?.id, name, brandId, productTypeId, model, serial, purchaseDate: noProof ? "" : purchaseDate, warrantyMonths: noProof ? undefined : months, invoiceKeys, problem, accessories, condition, photoKeys, signature,
        underWarranty: w === "yes", faultCovered: w !== "yes" ? false : c === "unsure" ? null : c === "yes", quickFix: q === "yes", tagUid: uid,
      });
      if (!r.ok) { cue("error"); return setError(r.error); }
      cue("done");
      setDone({ title: `${r.number} created`, text: "The receipt and tracking link are on the client's WhatsApp. Stick the tag on the item and pass it to the workshop.", go: { label: "Back to the queue", href: "/staff/advisor" }, alt: { label: "Open the job", href: r.next } });
    });

  // What each step needs before Continue.
  const missing = [
    !name.trim() ? "Enter the client's name." : !client && phone.replace(/\D/g, "").length < 8 ? "Enter the client's mobile number." : email && !/^\S+@\S+\.\S+$/.test(email) ? "Check the email address." : null,
    !brandId ? "Choose the brand." : null,
    w === null ? "Enter the purchase date, or tick No invoice." : !path ? "Say if the fault looks covered." : !q ? "Say if the client waits for a quick fix." : null,
    !problem.trim() ? "Describe the reported problem." : null,
    null,
  ];
  const go = (i: number) => {
    setError(null);
    setStep(i);
    setMaxStep((m) => Math.max(m, i));
    window.scrollTo({ top: 0 });
  };
  const next = () => {
    const m = missing[step];
    if (m) return setError(m);
    go(step + 1);
  };
  const info = path ? PATHS[path] : null;

  return (
    <div className="flex flex-1 flex-col gap-4">
      <DoneDialog done={done} onClose={() => router.push("/staff/advisor")} />
      {/* Steps (canvas A2): any step already reached can be opened again; finished ones keep their tick. */}
      <div className="flex items-center gap-3">
        {booking?.token && <TokenBadge token={booking.token} />}
        <nav className="stepper flex-1" aria-label="Check-in steps">
          {STEPS.map((label, i) => (
            <span key={label} className="contents">
              {i > 0 && <span className="sep" />}
              <button type="button" className={`st ${i === step ? "now" : i <= maxStep && !missing[i] && i !== 4 ? "done" : ""}`} aria-current={i === step ? "step" : undefined} disabled={i > maxStep || i === step} onClick={() => go(i)}>
                {i !== step && i <= maxStep && !missing[i] && i !== 4 ? <Icon name="check" size={14} /> : <span className="num">{i + 1}</span>} <span className="lbl">{label}</span>
              </button>
            </span>
          ))}
        </nav>
      </div>

      {step === 0 && (
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Card className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <span className="avatar" style={{ width: 48, height: 48 }}>{(name || "?").slice(0, 2).toUpperCase()}</span>
              <div>
                <div className="h3">{name || "New client"}</div>
                {client ? <StatusPill tone="success">Verified by WhatsApp code</StatusPill> : <span className="body-sm muted">Not verified yet: the receipt goes to this number.</span>}
              </div>
            </div>
            <Field label="Client name"><Input value={name} onChange={(e) => setName(titleCase(e.target.value))} autoCapitalize="words" autoComplete="off" /></Field>
            {client ? (
              <Field label="Mobile (verified)"><Input value={client.phone} readOnly className="num" /></Field>
            ) : (
              <Field label="Mobile (WhatsApp)"><PhoneInput value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="50 123 4567" /></Field>
            )}
            <Field label="Email" hint="Optional. For the receipt and invoices."><Input type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" autoComplete="off" /></Field>
          </Card>
          <Card className="flex flex-col gap-3">
            <span className="eyebrow">Booking</span>
            <dl className="kv">
              <dt>Token</dt><dd>{booking?.token ?? "None (desk check-in)"}</dd>
              <dt>Product</dt><dd>{brand ? `${brand.name} ${brand.products.find((p) => p.id === productTypeId)?.name ?? ""}` : "Choose on the next step"}</dd>
              <dt>Client says</dt><dd>{booking?.notes || "—"}</dd>
            </dl>
          </Card>
        </div>
      )}

      {step === 1 && device?.registered && (
        <p className="inset body-sm"><b>Registered purchase.</b> The client picked this item when booking. Details and warranty come from the sales counter{device.invoiceNumber ? ` (invoice ${device.invoiceNumber})` : ""}. Check the serial on the item.</p>
      )}
      {step === 1 && (
        <Card className="grid gap-4 md:grid-cols-2">
          <Field label="Brand">
            <select className="input" value={brandId} onChange={(e) => { setBrandId(e.target.value); setProductTypeId(""); }}>
              <option value="">Choose</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field label="Product">
            <select className="input" value={productTypeId} onChange={(e) => setProductTypeId(e.target.value)}>
              <option value="">Choose</option>
              {brand?.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Model"><Input value={model} onChange={(e) => setModel(e.target.value)} placeholder="e.g. Chatelet Air 2.0 55cm" /></Field>
          <Field label="Serial number"><Input value={serial} onChange={(e) => setSerial(e.target.value)} className="num" /></Field>
        </Card>
      )}

      {step === 2 && (
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div className="flex flex-col gap-4">
            <Card className="flex flex-col gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Purchase date" hint="From the invoice"><Input type="date" value={purchaseDate} max={localDate()} disabled={noProof} onChange={(e) => setPurchaseDate(e.target.value)} /></Field>
                <Field label="Warranty length" hint={`${brand?.name ?? "Brand"} standard: ${brandYears} yr`}>
                  <select className="input" value={years ?? brandYears} disabled={noProof} onChange={(e) => setYears(Number(e.target.value))}>
                    {[...new Set([...YEARS, brandYears])].sort((a, b) => a - b).map((y) => <option key={y} value={y}>{y} {y === 1 ? "year" : "years"}</option>)}
                  </select>
                </Field>
              </div>
              <label className="flex items-center gap-2 body-sm">
                <input type="checkbox" checked={noProof} onChange={(e) => setNoProof(e.target.checked)} /> No invoice or purchase date (not under warranty)
              </label>
              {device?.invoiceFileKey && invoiceKeys.length === 0 && <span className="body-sm muted">Invoice photo already on file from the sales counter.</span>}
              <Field label="Invoice"><PhotoInput kind="invoice" value={invoiceKeys} onChange={setInvoiceKeys} label="Invoice photo" max={2} /></Field>
            </Card>
          </div>
          <section className="flex flex-col gap-3">
            <div className="card flex flex-col gap-2" style={{ padding: 16 }}>
              <div className="flex items-baseline gap-3">
                <span className="num font-bold subtle">1</span>
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="h3">Under warranty?</div>
                  {w === null && <div className="body-sm muted">Worked out automatically from the purchase date and the warranty length.</div>}
                  {w !== null && (
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill tone={w === "yes" ? "success" : "warning"}>{w === "yes" ? "Yes, under warranty" : "No, not under warranty"}</StatusPill>
                      <span className="body-sm muted">{noProof ? "No proof of purchase." : until ? `${w === "yes" ? "Covered until" : "Expired on"} ${fmtDate(until)} (${months / 12} yr from ${fmtDate(purchaseDate)}).` : ""}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
            {w === "yes" && (
              <Q n={2} title="Does the fault look covered?" help="Manufacturing defect vs wear or impact. The line manager confirms after the inspection." value={c} set={setC} opts={[["yes", "Covered"], ["no", "Not covered"], ["unsure", "Not sure"]]} enabled />
            )}
            <Q n={w === "yes" ? 3 : 2} title="Quick fix while the client waits?" help="Fixable in minutes, e.g. a zipper. The job goes to the top of the technician's list." value={q} set={setQ} opts={[["yes", "Yes, client waits"], ["no", "No, leave it"]]} enabled />
            {info && (
              <Card className="flex flex-col gap-2" style={{ borderRadius: 20 }}>
                <span><StatusPill tone={info.tone}>{info.name}{q === "yes" ? " · client waiting" : ""}</StatusPill></span>
                <div className="h3">{info.title}</div>
                <p className="muted body-sm">{info.text}</p>
              </Card>
            )}
          </section>
        </div>
      )}

      {step === 3 && (
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          <Card className="flex flex-col gap-4">
            <Field label="Reported problem"><textarea className="textarea" rows={3} value={problem} onChange={(e) => setProblem(e.target.value)} placeholder="What the client says is wrong" /></Field>
            <Field label="Accessories handed in">
              <div className="flex flex-wrap gap-2">
                {ACCESSORIES.map((a) => (
                  <button key={a} type="button" className={`slot px-3 ${accessories.includes(a) ? "on" : ""}`} onClick={() => setAccessories(accessories.includes(a) ? accessories.filter((x) => x !== a) : [...accessories, a])}>{a}</button>
                ))}
              </div>
            </Field>
          </Card>
          <Card className="flex flex-col gap-4">
            <Field label="Visible condition"><Input value={condition} onChange={(e) => setCondition(e.target.value)} placeholder="e.g. scuffs on front shell, crack near wheel housing" /></Field>
            <Field label="Photos"><PhotoInput value={photoKeys} onChange={setPhotoKeys} /></Field>
          </Card>
        </div>
      )}

      {step === 4 && (
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          <Card className="flex flex-col gap-4">
            {info && <span><StatusPill tone={info.tone}>{info.name}</StatusPill></span>}
            <dl className="kv">
              <dt>Client</dt><dd>{name}</dd>
              <dt>Device</dt><dd>{brand?.name} {brand?.products.find((p) => p.id === productTypeId)?.name}{model ? ` · ${model}` : ""}</dd>
              <dt>Problem</dt><dd>{problem}</dd>
              <dt>Handed in</dt><dd>{accessories.length ? accessories.join(", ") : "Nothing extra"}</dd>
              <dt>Quick fix</dt><dd>{q === "yes" ? "Yes, the client waits on site" : "No"}</dd>
            </dl>
            <Field label="Client signature" hint="I agree to the service terms and confirm the device condition above.">
              <SignaturePad onChange={setSignature} />
            </Field>
          </Card>
          <div className="flex flex-col gap-4">
            {!uid && !tagError && (
              <ScanPrompt title="Tap a blank tag on the reader" hint="Then stick the tag on the item. Every job gets a tag, quick fixes too.">
                <Button variant="secondary" size="sm" onClick={() => void tryTag(`DEMO${Math.random().toString(16).slice(2, 10).toUpperCase()}`)}>No reader? Use a demo tag</Button>
              </ScanPrompt>
            )}
            {!uid && tagError && (
              <div className="scan" role="alert" style={{ borderColor: "var(--danger)" }}>
                <div className="h3" style={{ color: "var(--danger)" }}>Tag already in use</div>
                <div className="body-sm muted">{tagError}</div>
                <div className="body-sm">Tap a different blank tag now, it is read straight away.</div>
                <Button variant="secondary" size="sm" onClick={() => setTagError(null)}>Use a different tag</Button>
              </div>
            )}
            {uid && (
              <ScanPrompt success title="Tag ready" hint={<span className="num">UID {uid}</span>}>
                <Button variant="ghost" size="sm" onClick={() => setUid(null)}>Change tag</Button>
              </ScanPrompt>
            )}
          </div>
        </div>
      )}

      <div className="wizard-foot mt-auto">
        {step > 0 ? <Button variant="secondary" size="lg" onClick={() => { setError(null); setStep(step - 1); }}>Back</Button> : <span />}
        {error && <span className="body-sm order-first basis-full" style={{ color: "var(--danger)" }}>{error}</span>}
        <span className="hidden flex-1 md:block" />
        {step < 4 ? (
          <Button size="lg" onClick={next} className="flex-1 md:flex-none md:min-w-[220px]">Continue</Button>
        ) : (
          <Button size="lg" disabled={pending || !uid || !signature} onClick={submit} className="flex-1 md:flex-none md:min-w-[220px]">
            {pending ? "Saving…" : "Create job + send receipt"}
          </Button>
        )}
        {step === 4 && (!uid || !signature) && (
          <span className="need-hint basis-full">{!uid && !signature ? "Tap the tag and have the client sign." : !uid ? "Tap the tag to link it to this job." : "Have the client sign."}</span>
        )}
      </div>
    </div>
  );
}
