"use client";
import { useMemo, useState } from "react";
import { Button, Input } from "@/components/ui";

export type EditLine = { kind: "part" | "labour" | "other"; description: string; qty: number; unitPrice: number };
export type CatalogPart = { id: string; name: string; price: number; labourName: string | null; labourPrice: number; uses?: number };

/** Up to this many parts show as chips. Longer lists get a search box and the most used parts first. */
const CHIPS_MAX = 10;
const TOP = 8;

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

/** Price box that can be emptied while typing (an empty box counts as 0). */
function PriceInput({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <span className="price-in">
      <input type="text" inputMode="decimal" className="input num" aria-label={label} placeholder="0" value={value ? String(value) : ""}
        onChange={(e) => { const v = e.target.value.replace(/[^\d.]/g, ""); onChange(v ? Number(v) : 0); }} />
      <span className="body-sm muted">AED</span>
    </span>
  );
}

/**
 * Parts needed for a job, picked from the parts linked to this product (admin panel later; dummy
 * parts in the demo). Each part brings its own labour, shown under it. "Part not in the list" takes a
 * name and the line manager prices it. Technicians see no prices; `canPrice` (line manager) shows and edits them.
 */
export function PartsPicker({ catalogue, lines, onChange, canPrice = false }: { catalogue: CatalogPart[]; lines: EditLine[]; onChange: (l: EditLine[]) => void; canPrice?: boolean }) {
  const groups = useMemo(() => toGroups(lines, catalogue), [lines, catalogue]);
  const [custom, setCustom] = useState(false);
  const [customName, setCustomName] = useState("");
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const long = catalogue.length > CHIPS_MAX;
  // Most used first (ties keep the catalogue order); search matches every word anywhere in the name.
  const ranked = useMemo(() => catalogue.map((c, i) => ({ c, i })).sort((a, b) => (b.c.uses ?? 0) - (a.c.uses ?? 0) || a.i - b.i).map((x) => x.c), [catalogue]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length ? ranked.filter((c) => words.every((w) => c.name.toLowerCase().includes(w))) : null;
  const shown = !long ? catalogue : found ?? (all ? [...ranked].sort((a, b) => a.name.localeCompare(b.name)) : ranked.slice(0, TOP));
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
    setCustom(false);
  };
  const patch = (i: number, which: "part" | "labour", p: Partial<EditLine>) =>
    set(groups.map((g, j) => (j === i ? { ...g, [which]: { ...g[which]!, ...p } } : g)));
  const remove = (i: number) => set(groups.filter((_, j) => j !== i));
  const added = new Set(groups.map((g) => g.part.description));

  return (
    <div className="flex flex-col gap-2">
      {groups.map((g, i) => (
        <div key={`${g.part.description}-${i}`} className="part-card">
          <div className="part-row">
            <span className="part-name">{g.part.description}</span>
            <span className="stepper-qty">
              <button type="button" aria-label="One less" onClick={() => (g.part.qty > 1 ? patch(i, "part", { qty: g.part.qty - 1 }) : remove(i))}>−</button>
              <span className="num">{g.part.qty}</span>
              <button type="button" aria-label="One more" onClick={() => patch(i, "part", { qty: g.part.qty + 1 })}>+</button>
            </span>
            <button type="button" className="part-x" aria-label={`Remove ${g.part.description}`} onClick={() => remove(i)}>×</button>
          </div>
          {canPrice && (
            <div className="part-sub">
              <span className="min-w-0 flex-1">Part{g.part.qty > 1 ? ` (each)` : ""}</span>
              <PriceInput value={g.part.unitPrice} onChange={(n) => patch(i, "part", { unitPrice: n })} label="Part price AED" />
            </div>
          )}
          {g.labour ? (
            <div className="part-sub">
              <span className="min-w-0 flex-1">Labour · {g.labour.description}</span>
              {canPrice && <PriceInput value={g.labour.unitPrice} onChange={(n) => patch(i, "labour", { unitPrice: n })} label="Labour price AED" />}
            </div>
          ) : g.custom && canPrice ? (
            <button type="button" className="part-sub body-sm self-start" style={{ textDecoration: "underline", background: "none", border: 0, padding: 0 }}
              onClick={() => set(groups.map((x, j) => (j === i ? { ...x, labour: { kind: "labour", description: `Fit ${g.part.description.toLowerCase()}`, qty: 1, unitPrice: 0 } } : x)))}>
              + Add labour
            </button>
          ) : g.custom ? <div className="part-sub">Priced by the line manager</div> : null}
        </div>
      ))}

      {long && (
        <div className="part-search">
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${catalogue.length} parts`} aria-label="Search parts" />
          {!found && <span className="body-sm subtle">{all ? `All ${catalogue.length} parts, A to Z` : "Most used"}</span>}
          {found && <span className="body-sm subtle">{found.length ? `${found.length} found` : "No part matches. Add it as a part not in the list."}</span>}
        </div>
      )}
      <div className={`part-pick ${long && (all || found) ? "part-pick-scroll" : ""}`} role="group" aria-label="Add part">
        {shown.map((c) => (
          <button key={c.id} type="button" className={`part-chip ${added.has(c.name) ? "on" : ""}`} onClick={() => { add(c.id); if (found) setQ(""); }}>
            <span>+ {c.name}</span>
            {canPrice && <span className="num muted">{money(c.price)}</span>}
          </button>
        ))}
        {long && !found && <button type="button" className="part-chip part-more" onClick={() => setAll(!all)}><span>{all ? "Show fewer" : `All ${catalogue.length} parts`}</span></button>}
        <button type="button" className={`part-chip ${custom ? "on" : ""}`} onClick={() => { setCustom(!custom); if (!custom && q) setCustomName(q); }}><span>+ Part not in the list</span></button>
      </div>
      {custom && (
        <div className="flex gap-2">
          <Input value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="Part name" autoFocus onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCustom())} />
          <Button type="button" variant="secondary" disabled={!customName.trim()} onClick={addCustom}>Add</Button>
        </div>
      )}
      {lines.length > 0 && (
        <div className="flex items-center justify-between pt-1">
          <span className="body-sm muted">{groups.length} part{groups.length === 1 ? "" : "s"}</span>
          {canPrice && <span className="font-semibold num">Total {money(total)} AED</span>}
        </div>
      )}
    </div>
  );
}
