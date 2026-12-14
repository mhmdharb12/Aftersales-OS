"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Field, SignaturePad } from "@/components/ui";
import { LinesEditor, type EditLine } from "@/components/staff/LinesEditor";
import { useAct } from "@/components/staff/useAct";
import { counterQuickFix } from "@/app/staff/(app)/jobs/[id]/actions";

export function CounterQuote({ jobId, number, title, client, problem }: { jobId: string; number: string; title: string; client: string; problem: string }) {
  const router = useRouter();
  const { act, pending, error, setError } = useAct();
  const [lines, setLines] = useState<EditLine[]>([{ kind: "labour", description: "", qty: 1, unitPrice: 0 }]);
  const [sig, setSig] = useState<string | null>(null);
  const total = lines.reduce((a, l) => a + l.qty * l.unitPrice, 0);
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div>
        <span className="eyebrow">{number} · paid quick fix at the counter</span>
        <h1 className="h2">{title} · {client}</h1>
        <p className="muted body-sm">{problem}</p>
      </div>
      <Card className="flex flex-col gap-4">
        <Field label="Quote"><LinesEditor lines={lines} onChange={setLines} /></Field>
        <Field label="Client approves and signs" hint={`I approve the repair above for ${total.toLocaleString("en-US")} AED.`}><SignaturePad onChange={setSig} /></Field>
        {error && <p className="body-sm" style={{ color: "var(--danger)" }}>{error}</p>}
        <Button size="lg" variant="success" block disabled={pending || total <= 0}
          onClick={() => (sig ? act(() => counterQuickFix(jobId, lines, sig), () => router.push(`/staff/jobs/${jobId}`)) : setError("The client needs to sign."))}>
          Paid {total.toLocaleString("en-US")} AED at the counter · fix now
        </Button>
      </Card>
    </div>
  );
}
