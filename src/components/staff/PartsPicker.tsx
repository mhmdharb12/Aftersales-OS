"use client";
import { useMemo, useState } from "react";
import { Button, Input } from "@/components/ui";

export type EditLine = { kind: "part" | "labour" | "other"; description: string; qty: number; unitPrice: number };
export type CatalogPart = { id: string; name: string; price: number; labourName: string | null; labourPrice: number };

/** A part and the labour that comes with it, shown and removed together. */
type Group = { part: EditLine; labour: EditLine | null; custom: boolean };

const money = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

function toGroups(lines: EditLine[], catalogue: CatalogPart[]): Group[] {
  const out: Group[] = [];
  for (const l of lines) {
    const last = out[out.length - 1];
    if (l.kind === "labour" && last && !last.labour) last.labour = l;
    else out.push({ part: l, labour: null, custom: !catalogue.some((c) => c.name === l.description) });
  }
  return out;
}
const toLines = (gs: Group[]) => gs.flatMap((g) => (g.labour ? [g.part, g.labour] : [g.part]));

/**
 * Parts needed for a job, picked from the parts linked to this product (admin panel later; dummy
 * parts in the demo). Each part adds its own labour line. "Part not in the list" takes a name and
 * the line manager prices it. `canPrice` lets the line manager change prices before the quote goes out.
 */
export function PartsPicker({ catalogue, lines, onChange, canPrice = false }: { catalogue: CatalogPart[]; lines: EditLine[]; onChange: (l: EditLine[]) => void; canPrice?: boolean }) {
  const groups = useMemo(() => toGroups(lines, catalogue), [lines, catalogue]);
  const [pick, setPick] = useState("");
  const [customName, setCustomName] = useState("");
  const set = (gs: Group[]) => onChange(toLines(gs));
  const total = lines.reduce((a, l) => a + (l.qty || 0) * (l.unitPrice || 0), 0);

  const add = (id: string) => {
    const c = catalogue.find((x) => x.id === id);
    if (!c) return;
    const i = groups.findIndex((g) => g.part.description === c.name);
    if (i >= 0) return set(groups.map((g, j) => (j === i ? { ...g, part: { ...g.part, qty: g.part.qty + 1 } } : g)));
    set([
      ...groups,
      {
        part: { kind: "part", description: c.name, qty: 1, unitPrice: c.price },
        labour: c.labourName ? { kind: "labour", description: c.labourName, qty: 1, unitPrice: c.labourPrice } : null,
        custom: false,
      },
    ]);
  };
  const addCustom = () => {
    if (!customName.trim()) return;
    set([...groups, { part: { kind: "part", description: customName.trim(), qty: 1, unitPrice: 0 }, labour: null, custom: true }]);
    setCustomName("");
    setPick("");
  };
  const patch = (i: number, which: "part" | "labour", p: Partial<EditLine>) =>
    set(groups.map((g, j) => (j === i ? { ...g, [which]: { ...g[which]!, ...p } } : g)));

  return (
    <div className="flex flex-col gap-2">
      {groups.map((g, i) => (
        <div key={`${g.part.description}-${i}`} className="inset flex flex-col gap-1.5" style={{ padding: "10px 12px" }}>
          <div className="flex items-start gap-2">
            <span className="min-w-0 flex-1 font-semibold" style={{ paddingTop: 6 }}>{g.part.description}</span>
            <button type="button" className="btn btn-ghost btn-sm" style={{ minWidth: 32, padding: 0 }} aria-label={`Remove ${g.part.description}`} onClick={() => set(groups.filter((_, j) => j !== i))}>×</button>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex flex-1 items-center gap-1">
              <button type="button" className="btn btn-secondary btn-sm" style={{ minWidth: 32, padding: 0 }} aria-label="One less" onClick={() => (g.part.qty > 1 ? patch(i, "part", { qty: g.part.qty - 1 }) : set(groups.filter((_, j) => j !== i)))}>−</button>
              <span className="num" style={{ minWidth: 24, textAlign: "center" }}>{g.part.qty}</span>
              <button type="button" className="btn btn-secondary btn-sm" style={{ minWidth: 32, padding: 0 }} aria-label="One more" onClick={() => patch(i, "part", { qty: g.part.qty + 1 })}>+</button>
            </span>
            {canPrice ? (
              <Input type="number" min={0} value={g.part.unitPrice} onChange={(e) => patch(i, "part", { unitPrice: Number(e.target.value) })} aria-label="Part price AED" className="num" style={{ width: 92, minHeight: 36, height: 36 }} />
            ) : (
              <span className="num body-sm">{g.custom && !g.part.unitPrice ? "Price by manager" : `${money(g.part.unitPrice * g.part.qty)} AED`}</span>
            )}
          </div>
          {g.labour && (
            <div className="flex items-center gap-2 body-sm muted">
              <span className="min-w-0 flex-1">Labour · {g.labour.description}</span>
              {canPrice ? (
                <Input type="number" min={0} value={g.labour.unitPrice} onChange={(e) => patch(i, "labour", { unitPrice: Number(e.target.value) })} aria-label="Labour price AED" className="num" style={{ width: 92, minHeight: 32, height: 32 }} />
              ) : <span className="num">{money(g.labour.unitPrice)} AED</span>}
            </div>
          )}
          {g.custom && canPrice && !g.labour && (
            <button type="button" className="body-sm self-start" style={{ color: "var(--ink-2)", textDecoration: "underline", background: "none", border: 0, padding: 0 }}
              onClick={() => set(groups.map((x, j) => (j === i ? { ...x, labour: { kind: "labour", description: `Fit ${g.part.description.toLowerCase()}`, qty: 1, unitPrice: 0 } } : x)))}>
              + Add labour
            </button>
          )}
        </div>
      ))}

      <select className="input" value={pick} aria-label="Add part"
        onChange={(e) => { const v = e.target.value; if (v === "__custom") setPick(v); else { add(v); setPick(""); } }}>
        <option value="">+ Add part…</option>
        {catalogue.map((c) => <option key={c.id} value={c.id}>{c.name} · {money(c.price)} AED{c.labourName ? ` + labour ${money(c.labourPrice)}` : ""}</option>)}
        <option value="__custom">Part not in the list…</option>
      </select>
      {pick === "__custom" && (
        <div className="flex gap-2">
          <Input value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="Part name" autoFocus onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCustom())} />
          <Button type="button" variant="secondary" disabled={!customName.trim()} onClick={addCustom}>Add</Button>
        </div>
      )}
      {lines.length > 0 && (
        <div className="flex items-center justify-between pt-1">
          <span className="body-sm muted">{groups.length} part{groups.length === 1 ? "" : "s"}</span>
          <span className="font-semibold num">Total {money(total)} AED</span>
        </div>
      )}
    </div>
  );
}
