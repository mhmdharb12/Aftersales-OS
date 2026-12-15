"use client";
import { cue } from "@/lib/feedback/cue";
import { titleCase } from "@/lib/text/name";
import { useState, useTransition } from "react";
import { Button, Card, Choice, Field, Icon, Input, PhoneInput, StatusPill } from "@/components/ui";
import { PhotoInput } from "@/components/staff/PhotoInput";
import type { BrandOpt } from "@/app/(client)/_lib/Intake";
import { localDate } from "@/lib/time";
import { lookupClient, registerPurchase } from "./actions";

const STEPS = ["Client", "Item and invoice"] as const;
const YEARS = [1, 2, 3, 5, 10];
const fmt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

type Known = Awaited<ReturnType<typeof lookupClient>>;

/** Two steps: who bought it, then what they bought (invoice + serial). Ends with a WhatsApp confirmation to the client. */
export function RegisterForm({ brands }: { brands: BrandOpt[] }) {
  const [step, setStep] = useState(0);
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [known, setKnown] = useState<Known>(null);
  const [brandId, setBrandId] = useState("");
  const [productTypeId, setProductTypeId] = useState("");
  const [model, setModel] = useState("");
  const [serial, setSerial] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(localDate());
  const [years, setYears] = useState<number | null>(null);
  const [invoiceKeys, setInvoiceKeys] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ item: string; until: string } | null>(null);
  const [pending, start] = useTransition();

  const brand = brands.find((b) => b.id === brandId);
  const brandYears = Math.max(1, Math.round((brand?.warrantyMonths ?? 24) / 12));

  const toItem = () =>
    start(async () => {
      setError(null);
      if (phone.replace(/\D/g, "").length < 8) return setError("Enter the client's mobile number.");
      const k = await lookupClient(phone);
      if (!k) return setError("Enter a valid mobile number, e.g. 050 123 4567.");
      setKnown(k);
      if (!name.trim() && k.name) setName(k.name);
      if (!name.trim() && !k.name) return setError("Enter the client's name.");
      setStep(1);
    });

  const submit = () =>
    start(async () => {
      setError(null);
      const r = await registerPurchase({ phone, name, brandId, productTypeId, model, serial, invoiceNumber, purchaseDate, warrantyYears: years ?? brandYears, invoiceKeys });
      if (!r.ok) { cue("error"); return setError(r.error); }
      cue("done");
      setDone({ item: `${brand?.name ?? ""} ${model || brand?.products.find((p) => p.id === productTypeId)?.name || ""}`.trim(), until: r.until });
    });

  const reset = () => {
    setStep(0); setPhone(""); setName(""); setKnown(null); setBrandId(""); setProductTypeId(""); setModel(""); setSerial("");
    setInvoiceNumber(""); setPurchaseDate(localDate()); setYears(null); setInvoiceKeys([]); setError(null); setDone(null);
  };

  if (done) {
    return (
      <Card className="flex flex-col items-start gap-3">
        <StatusPill tone="success">Registered</StatusPill>
        <div className="h2" style={{ overflowWrap: "anywhere" }}>{done.item}</div>
        <p className="muted">Under warranty until <b>{fmt(done.until)}</b>. The client has a WhatsApp confirmation. Next time they book with this number, they just pick this item.</p>
        <Button size="lg" onClick={reset}>Register another purchase</Button>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h1 className="h3">Register a purchase</h1>
        <p className="body-sm muted">Link the item to the client&apos;s phone. Their warranty is then checked automatically when they come for service.</p>
      </div>
      <nav className="stepper" aria-label="Steps">
        {STEPS.map((label, i) => (
          <span key={label} className="contents">
            {i > 0 && <span className="sep" />}
            <button type="button" className={`st ${i === step ? "now" : i < step ? "done" : ""}`} disabled={i >= step} onClick={() => setStep(i)}>
              {i < step ? <Icon name="check" size={14} /> : <span className="num">{i + 1}</span>} <span className="lbl">{label}</span>
            </button>
          </span>
        ))}
      </nav>

      {step === 0 && (
        <div className="flex flex-col gap-4">
          <Field label="Client mobile (WhatsApp)"><PhoneInput value={phone} onChange={(e) => { setPhone(e.target.value); setKnown(null); }} placeholder="50 123 4567" /></Field>
          <Field label="Client name"><Input value={name} onChange={(e) => setName(titleCase(e.target.value))} autoCapitalize="words" autoComplete="off" placeholder="Full name" /></Field>
        </div>
      )}

      {step === 1 && (
        <div className="flex flex-col gap-4">
          <div className="inset flex flex-col gap-1 body-sm">
            <span><b style={{ overflowWrap: "anywhere" }}>{name}</b> · <span className="num">{known?.phone}</span></span>
            {known?.items.length ? (
              <span className="muted" style={{ overflowWrap: "anywhere" }}>Already owns: {known.items.map((i) => i.label).join(", ")}</span>
            ) : <span className="muted">First registered item for this number.</span>}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Brand">
              <select className="input" value={brandId} onChange={(e) => { setBrandId(e.target.value); setProductTypeId(""); setYears(null); }}>
                <option value="">Choose a brand</option>
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
            <Field label="Model" hint="Optional"><Input value={model} onChange={(e) => setModel(e.target.value)} placeholder="e.g. Chatelet Air 2.0 55cm" /></Field>
          </div>
          {brand && (
            <Field label="Product">
              <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                {brand.products.map((p) => <Choice key={p.id} selected={productTypeId === p.id} onClick={() => setProductTypeId(p.id)} className="text-sm">{p.name}</Choice>)}
              </div>
            </Field>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Serial number" hint="From the label on the item"><Input value={serial} onChange={(e) => setSerial(e.target.value)} className="num" autoComplete="off" /></Field>
            <Field label="Invoice number"><Input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} className="num" autoComplete="off" /></Field>
            <Field label="Invoice date"><Input type="date" value={purchaseDate} max={localDate()} onChange={(e) => setPurchaseDate(e.target.value)} /></Field>
            <Field label="Warranty length" hint={brand ? `${brand.name} standard: ${brandYears} yr` : undefined}>
              <select className="input" value={years ?? brandYears} onChange={(e) => setYears(Number(e.target.value))}>
                {[...new Set([...YEARS, brandYears])].sort((a, b) => a - b).map((y) => <option key={y} value={y}>{y} {y === 1 ? "year" : "years"}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Invoice"><PhotoInput kind="invoice" value={invoiceKeys} onChange={setInvoiceKeys} label="Invoice photo" max={2} /></Field>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {error && <span className="body-sm basis-full" style={{ color: "var(--danger)" }}>{error}</span>}
        {step > 0 && <Button variant="secondary" size="lg" onClick={() => { setError(null); setStep(0); }}>Back</Button>}
        <Button size="lg" className="flex-1" disabled={pending} onClick={step === 0 ? toItem : submit}>
          {step === 0 ? (pending ? "Checking…" : "Continue") : pending ? "Saving…" : "Register and send WhatsApp"}
        </Button>
      </div>
    </Card>
  );
}
