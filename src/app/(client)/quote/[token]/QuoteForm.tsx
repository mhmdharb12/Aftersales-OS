"use client";
import { cue } from "@/lib/feedback/cue";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, SignaturePad } from "@/components/ui";
import { submitQuote } from "../../_lib/client-actions";

type Line = { id: string; description: string; kind: string; amount: number };
/** A part and the labour that follows it: approved or left out together. */
type Item = { ids: string[]; main: Line; labour: Line | null; amount: number };

function toItems(lines: Line[]): Item[] {
  const out: Item[] = [];
  for (const l of lines) {
    const last = out[out.length - 1];
    if (l.kind === "labour" && last && !last.labour && last.main.kind === "part") {
      last.labour = l; last.ids.push(l.id); last.amount += l.amount;
    } else out.push({ ids: [l.id], main: l, labour: null, amount: l.amount });
  }
  return out;
}

export function QuoteForm({ token, lines }: { token: string; lines: Line[] }) {
  const router = useRouter();
  const items = toItems(lines);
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
      if (!r.ok) { cue("error"); return setError(r.error); }
      cue(ids.length ? "done" : "success");
      router.push(r.next);
    });
  return (
    <>
      <Card flush>
        <div className="list">
          {items.map((it) => {
            const on = it.ids.every((id) => picked.includes(id));
            return (
              <label key={it.main.id} className="row check" style={{ cursor: "pointer", alignItems: "flex-start" }}>
                <input type="checkbox" checked={on} onChange={(e) => setPicked(e.target.checked ? [...new Set([...picked, ...it.ids])] : picked.filter((x) => !it.ids.includes(x)))} />
                <span className="row-main" style={{ overflowWrap: "anywhere" }}>
                  <span className="font-semibold">{it.main.description}</span>
                  <span className="body-sm subtle block">
                    {it.labour ? <>Part {it.main.amount} AED + {it.labour.description.toLowerCase()} {it.labour.amount} AED</> : it.main.kind === "labour" ? "Labour" : it.main.kind === "part" ? "Part" : "Other"}
                  </span>
                </span>
                <span className="num font-semibold" style={{ whiteSpace: "nowrap" }}>{it.amount} AED</span>
              </label>
            );
          })}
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
      {picked.length === 0 && <p className="need-hint">Tick at least one item to approve, or decline below.</p>}
      <Button variant="ghost" block disabled={pending} onClick={() => go([])}>Decline all, collect without repair</Button>
    </>
  );
}
