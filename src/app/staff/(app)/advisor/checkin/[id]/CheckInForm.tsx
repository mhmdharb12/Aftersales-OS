"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Choice, Field, Icon, Input, PhoneInput, ScanPrompt, SignaturePad, StatusPill, TokenBadge } from "@/components/ui";
import { PhotoInput } from "@/components/staff/PhotoInput";
import { onTag } from "@/lib/device/tag-reader";
import type { BrandOpt } from "@/app/(client)/_lib/Intake";
import { checkIn, warrantyHint } from "../../actions";

const ACCESSORIES = ["Charger / cable", "Original box", "Strap", "Cover / bag", "Lock key", "Detachable parts"];
type Tri = "yes" | "no" | "unsure" | null;

const PATHS = {
  A: { tone: "success", name: "Path A · Quick fix", title: "Fix on the spot, free", text: "Covered and quick. Repair at the desk now, then hand over with the collection code." },
  B: { tone: "info", name: "Path B · Warranty flow", title: "Send to workshop and brand", text: "Pair a tag. The technician inspects and the line manager sends the claim to the brand with photos." },
  C: { tone: "warning", name: "Path C · Paid repair", title: "Quote, approve, pay, repair", text: "Pair a tag. The workshop prices it; the client approves and pays before the repair starts." },
  CQ: { tone: "warning", name: "Path C · Paid quick fix", title: "Quote and fix at the counter", text: "Quote it now, the client signs on this tablet and pays at the counter, then fix it on the spot. No tag." },
} as const;

const STEPS = ["Client", "Device", "Condition", "Triage", "Sign + tag"] as const;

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

export function CheckInForm({ brands, booking, client }: {
  brands: BrandOpt[];
  booking: { id: string; token: string | null; brandId: string | null; productTypeId: string | null; notes: string | null } | null;
  client: { id: string; name: string; phone: string } | null;
}) {
  const router = useRouter();
  const [name, setName] = useState(client?.name ?? "");
  const [phone, setPhone] = useState("");
  const [brandId, setBrandId] = useState(booking?.brandId ?? "");
  const [productTypeId, setProductTypeId] = useState(booking?.productTypeId ?? "");
  const [model, setModel] = useState("");
  const [serial, setSerial] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [invoiceKeys, setInvoiceKeys] = useState<string[]>([]);
  const [problem, setProblem] = useState(booking?.notes ?? "");
  const [accessories, setAccessories] = useState<string[]>([]);
  const [condition, setCondition] = useState("");
  const [photoKeys, setPhotoKeys] = useState<string[]>([]);
  const [signature, setSignature] = useState<string | null>(null);
  const [w, setW] = useState<Tri>(null);
  const [c, setC] = useState<Tri>(null);
  const [q, setQ] = useState<Tri>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [hint, setHint] = useState<{ months: number; until: string; inWarranty: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [step, setStep] = useState(0);

  const brand = brands.find((b) => b.id === brandId);
  useEffect(() => {
    if (!brandId || !purchaseDate) return;
    warrantyHint(brandId, purchaseDate).then(setHint);
  }, [brandId, purchaseDate]);

  // Path from the three triage answers, in blueprint order.
  const path = useMemo<keyof typeof PATHS | null>(() => {
    if (w === "no" || c === "no") return q === "yes" ? "CQ" : q === "no" ? "C" : null;
    if (w === "yes" && c === "unsure") return "B";
    if (w === "yes" && c === "yes") return q === "yes" ? "A" : q === "no" ? "B" : null;
    return null;
  }, [w, c, q]);
  const needsTag = path === "B" || path === "C";

  // Listen for the tag (USB reader on the tablet, or phone NFC) on the last step, once a tag is needed.
  useEffect(() => (step === 4 && needsTag && !uid ? onTag((u) => setUid(u)) : undefined), [step, needsTag, uid]);

  const submit = () =>
    start(async () => {
      setError(null);
      if (!signature) return setError("Ask the client to sign the check-in terms.");
      const r = await checkIn({
        bookingId: booking?.id, clientId: client?.id, phone: client ? undefined : phone,
        name, brandId, productTypeId, model, serial, purchaseDate, invoiceKeys, problem, accessories, condition, photoKeys, signature,
        underWarranty: w === "yes", faultCovered: c === "unsure" ? null : c === "yes", quickFix: q === "yes" && c !== "unsure", tagUid: uid ?? undefined,
      });
      if (!r.ok) return setError(r.error);
      router.push(r.next);
    });

  // What each step needs before Continue.
  const missing = [
    !name.trim() ? "Enter the client's name." : !client && phone.replace(/\D/g, "").length < 8 ? "Enter the client's mobile number." : null,
    !brandId ? "Choose the brand." : null,
    !problem.trim() ? "Describe the reported problem." : null,
    !path ? "Answer the triage questions." : null,
    null,
  ];
  const next = () => {
    const m = missing[step];
    if (m) return setError(m);
    setError(null);
    setStep(step + 1);
    window.scrollTo({ top: 0 });
  };
  const info = path ? PATHS[path] : null;
  const warrantyText = hint && brandId && purchaseDate ? `${hint.months}-month warranty, until ${hint.until}` : null;

  return (
    <div className="flex flex-col gap-4">
      {/* Steps (canvas A2): done steps can be revisited */}
      <div className="flex items-center gap-3">
        {booking?.token && <TokenBadge token={booking.token} />}
        <nav className="stepper flex-1" aria-label="Check-in steps">
          {STEPS.map((label, i) => (
            <span key={label} className="contents">
              {i > 0 && <span className="sep" />}
              <button type="button" className={`st ${i < step ? "done" : i === step ? "now" : ""}`} aria-current={i === step ? "step" : undefined} disabled={i >= step} onClick={() => i < step && setStep(i)}>
                {i < step ? <Icon name="check" size={14} /> : <span className="num">{i + 1}</span>} <span className="lbl">{label}</span>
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
            <Field label="Client name"><Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></Field>
            {client ? (
              <Field label="Mobile (verified)"><Input value={client.phone} readOnly className="num" /></Field>
            ) : (
              <Field label="Mobile (WhatsApp)"><PhoneInput value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="50 123 4567" /></Field>
            )}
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

      {step === 1 && (
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Card className="grid gap-4 lg:grid-cols-2">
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
          <div className="flex flex-col gap-4">
            <Card className="flex flex-col gap-3">
              <span className="eyebrow">Warranty check</span>
              <Field label="Purchase date" hint="From the invoice"><Input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} /></Field>
              {warrantyText ? (
                <div className="flex flex-col gap-2">
                  <span className="body-sm muted">{warrantyText}</span>
                  <span><StatusPill tone={hint!.inWarranty ? "success" : "warning"}>{hint!.inWarranty ? "In warranty period" : "Warranty expired"}</StatusPill></span>
                </div>
              ) : <span className="body-sm subtle">Pick the brand and purchase date to check the warranty.</span>}
            </Card>
            <Card><Field label="Invoice"><PhotoInput kind="invoice" value={invoiceKeys} onChange={setInvoiceKeys} label="Invoice photo" max={2} /></Field></Card>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="grid items-start gap-4 md:grid-cols-2">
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

      {step === 3 && (
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <section className="flex flex-col gap-3">
            <Q n={1} title="Under warranty?" help={warrantyText ? `${warrantyText}: ${hint!.inWarranty ? "in warranty" : "expired"}.` : "Purchase date and invoice against the brand warranty period."} value={w} set={(v) => { setW(v); setC(null); setQ(null); setUid(null); }} opts={[["yes", "Yes"], ["no", "No"]]} enabled />
            <Q n={2} title="Is the fault covered?" help="Manufacturing defect vs wear or impact. Unsure goes to the brand." value={c} set={(v) => { setC(v); setQ(null); setUid(null); }} opts={[["yes", "Covered"], ["no", "Not covered"], ["unsure", "Unsure, ask brand"]]} enabled={w === "yes"} />
            <Q n={3} title={w === "no" || c === "no" ? "Quick paid fix at the desk?" : "Quick fix at the desk?"} help="Fixable in minutes, e.g. a zipper." value={q} set={(v) => { setQ(v); setUid(null); }} opts={[["yes", "Yes, fix now"], ["no", "No, workshop"]]} enabled={w === "no" || c === "no" || c === "yes"} />
          </section>
          <Card className="flex flex-col gap-3 md:sticky md:top-[calc(76px+var(--sa-top))]" style={{ borderRadius: 20 }}>
            <span className="eyebrow">Result</span>
            {info ? (
              <>
                <span><StatusPill tone={info.tone}>{info.name}</StatusPill></span>
                <h2 className="h2">{info.title}</h2>
                <p className="muted body-sm">{info.text}</p>
              </>
            ) : <p className="muted body-sm">The result appears as you answer.</p>}
          </Card>
        </div>
      )}

      {step === 4 && (
        <div className="grid items-start gap-4 md:grid-cols-2">
          <Card className="flex flex-col gap-4">
            {info && <span><StatusPill tone={info.tone}>{info.name}</StatusPill></span>}
            <dl className="kv">
              <dt>Client</dt><dd>{name}</dd>
              <dt>Device</dt><dd>{brand?.name} {brand?.products.find((p) => p.id === productTypeId)?.name}{model ? ` · ${model}` : ""}</dd>
              <dt>Problem</dt><dd>{problem}</dd>
              <dt>Handed in</dt><dd>{accessories.length ? accessories.join(", ") : "Nothing extra"}</dd>
            </dl>
            <Field label="Client signature" hint="I agree to the service terms and confirm the device condition above.">
              <SignaturePad onChange={setSignature} />
            </Field>
          </Card>
          <div className="flex flex-col gap-4">
            {needsTag && !uid && (
              <ScanPrompt title="Tap a blank tag on the reader" hint="Then stick the tag on the device.">
                <Button variant="secondary" size="sm" onClick={() => setUid(`DEMO${Math.random().toString(16).slice(2, 12).toUpperCase()}`)}>No reader? Use a demo tag</Button>
              </ScanPrompt>
            )}
            {needsTag && uid && <ScanPrompt success title="Tag ready" hint={<span className="num">UID {uid}</span>} />}
            {!needsTag && info && (
              <Card className="flex flex-col gap-2"><span className="eyebrow">No tag needed</span><p className="body-sm muted">{info.text}</p></Card>
            )}
          </div>
        </div>
      )}

      <div className="wizard-foot">
        {step > 0 ? <Button variant="secondary" size="lg" onClick={() => { setError(null); setStep(step - 1); }}>Back</Button> : <span />}
        {error && <span className="body-sm order-first basis-full" style={{ color: "var(--danger)" }}>{error}</span>}
        <span className="hidden flex-1 md:block" />
        {step < 4 ? (
          <Button size="lg" onClick={next} className="flex-1 md:flex-none md:min-w-[220px]">Continue</Button>
        ) : path && (
          <Button size="lg" variant={path === "A" ? "success" : "primary"} disabled={pending || (needsTag && !uid)} onClick={submit} className="flex-1 md:flex-none">
            {pending ? "Saving…" : path === "A" ? "Fix now · free" : path === "CQ" ? "Quote at the counter" : "Create job + send receipt"}
          </Button>
        )}
      </div>
    </div>
  );
}
