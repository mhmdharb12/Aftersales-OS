"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Field, Icon, SignaturePad } from "@/components/ui";
import { LinesEditor, type EditLine } from "@/components/staff/LinesEditor";
import { useAct } from "@/components/staff/useAct";
import { counterQuickFix } from "@/app/staff/(app)/jobs/[id]/actions";

const STEPS = ["Price it", "Client signs", "Paid + fix"] as const;

/** Paid quick fix as a 3-step wizard: advisor prices it, turns the tablet to the client to sign, takes payment. */
export function CounterQuote({ jobId, number, title, client, problem }: { jobId: string; number: string; title: string; client: string; problem: string }) {
  const router = useRouter();
  const { act, pending, error, setError } = useAct();
  const [step, setStep] = useState(0);
  const [lines, setLines] = useState<EditLine[]>([{ kind: "labour", description: "", qty: 1, unitPrice: 0 }]);
  const [sig, setSig] = useState<string | null>(null);
  const total = lines.reduce((a, l) => a + l.qty * l.unitPrice, 0);
  const aed = `${total.toLocaleString("en-US")} AED`;
  const next = () => {
    if (step === 0 && (total <= 0 || lines.some((l) => !l.description.trim()))) return setError("Add a description and a price for each line.");
    if (step === 1 && !sig) return setError("The client needs to sign.");
    setError(null);
    setStep(step + 1);
  };
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="eyebrow">{number} · paid quick fix at the counter</span>
          <h1 className="h3">{title} · {client}</h1>
        </div>
        <nav className="stepper" aria-label="Steps">
          {STEPS.map((l, i) => (
            <span key={l} className="contents">
              {i > 0 && <span className="sep" />}
              <span className={`st ${i < step ? "done" : i === step ? "now" : ""}`}>{i < step ? <Icon name="check" size={14} /> : i + 1} <span className="lbl">{l}</span></span>
            </span>
          ))}
        </nav>
      </div>

      {step === 0 && (
        <Card className="flex flex-col gap-4">
          {problem && <p className="inset body-sm"><b>Reported:</b> {problem}</p>}
          <Field label="Quote lines"><LinesEditor lines={lines} onChange={setLines} /></Field>
          <div className="flex justify-between font-semibold"><span>Total</span><span className="num">{aed}</span></div>
        </Card>
      )}
      {step === 1 && (
        <Card className="flex flex-col gap-4">
          <span className="eyebrow">Please check and sign</span>
          <div className="list">
            {lines.map((l, i) => <div key={i} className="row" style={{ minHeight: 44, padding: "8px 0" }}><span className="row-main">{l.description}</span><span className="num">{(l.qty * l.unitPrice).toLocaleString("en-US")} AED</span></div>)}
          </div>
          <div className="flex justify-between h3"><span>Total</span><span className="num">{aed}</span></div>
          <Field label="Client signature" hint={`I approve the repair above for ${aed}.`}><SignaturePad onChange={setSig} /></Field>
        </Card>
      )}
      {step === 2 && (
        <Card className="flex flex-col items-center gap-3 py-8 text-center">
          <span className="eyebrow">Take payment at the counter</span>
          <div className="stat-v">{aed}</div>
          <p className="body-sm muted">Once paid, fix it on the spot. The job moves to Ready and the client gets the collection code.</p>
        </Card>
      )}

      <div className="wizard-foot">
        {error && <span className="body-sm order-first basis-full" style={{ color: "var(--danger)" }}>{error}</span>}
        {step > 0 && <Button variant="secondary" size="lg" onClick={() => { setError(null); setStep(step - 1); }}>Back</Button>}
        <span className="hidden flex-1 md:block" />
        {step < 2 ? (
          <Button size="lg" className="flex-1 md:flex-none md:min-w-[220px]" onClick={next}>{step === 0 ? "Show the client" : "Signed · continue"}</Button>
        ) : (
          <Button size="lg" variant="success" className="flex-1 md:flex-none" disabled={pending}
            onClick={() => act(() => counterQuickFix(jobId, lines, sig!), () => router.push(`/staff/jobs/${jobId}`))}>
            Paid {aed} · fix now
          </Button>
        )}
      </div>
    </div>
  );
}
