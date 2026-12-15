"use client";
import { cue } from "@/lib/feedback/cue";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input } from "@/components/ui";
import { fakePay } from "../../_lib/client-actions";

export function PayForm({ token, amount }: { token: string; amount: number }) {
  const router = useRouter();
  const [card, setCard] = useState("4242 4242 4242 4242");
  const [exp, setExp] = useState("12/28");
  const [cvc, setCvc] = useState("123");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await fakePay(token); if (r.ok) { cue("done"); router.push(r.next); } else { cue("error"); setError(r.error); } }); }}>
      <Field label="Card number"><Input value={card} onChange={(e) => setCard(e.target.value)} inputMode="numeric" className="num" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Expiry"><Input value={exp} onChange={(e) => setExp(e.target.value)} className="num" /></Field>
        <Field label="CVC"><Input value={cvc} onChange={(e) => setCvc(e.target.value)} className="num" /></Field>
      </div>
      {error && <p className="body-sm" style={{ color: "var(--danger)" }}>{error}</p>}
      <Button size="lg" block disabled={pending}>{pending ? "Processing…" : `Pay ${amount} AED`}</Button>
    </form>
  );
}
