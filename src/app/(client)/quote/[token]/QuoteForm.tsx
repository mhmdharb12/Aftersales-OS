"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, SignaturePad } from "@/components/ui";
import { submitQuote } from "../../_lib/client-actions";

export function QuoteForm({ token, lines }: { token: string; lines: { id: string; description: string; kind: string; amount: number }[] }) {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>(lines.map((l) => l.id));
  const [sig, setSig] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const total = lines.filter((l) => picked.includes(l.id)).reduce((a, l) => a + l.amount, 0);
  const go = (ids: string[]) =>
    start(async () => {
      setError(null);
      if (ids.length && !sig) return setError("Please sign to approve.");
      const r = await submitQuote(token, ids, sig);
      if (!r.ok) return setError(r.error);
      router.push(r.next);
    });
  return (
    <>
      <Card flush>
        <div className="list">
          {lines.map((l) => (
            <label key={l.id} className="row check" style={{ cursor: "pointer" }}>
              <input type="checkbox" checked={picked.includes(l.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, l.id] : picked.filter((x) => x !== l.id))} />
              <span className="row-main">
                <span className="font-semibold">{l.description}</span>
                <span className="body-sm subtle block">{l.kind === "labour" ? "Labour" : l.kind === "part" ? "Part and fitting" : "Other"}</span>
              </span>
              <span className="num font-semibold">{l.amount} AED</span>
            </label>
          ))}
          <div className="row"><span className="row-main font-semibold">Total to pay</span><span className="num h3">{total} AED</span></div>
        </div>
      </Card>
      <div className="flex flex-col gap-2">
        <span className="label">Sign to approve the selected items</span>
        <SignaturePad onChange={setSig} />
      </div>
      {error && <p className="body-sm" style={{ color: "var(--danger)" }}>{error}</p>}
      <Button size="lg" block disabled={pending || picked.length === 0} onClick={() => go(picked)}>
        {pending ? "Sending…" : picked.length === lines.length ? `Approve all · ${total} AED` : `Approve selected · ${total} AED`}
      </Button>
      <Button variant="ghost" block disabled={pending} onClick={() => go([])}>Decline all, collect without repair</Button>
    </>
  );
}
