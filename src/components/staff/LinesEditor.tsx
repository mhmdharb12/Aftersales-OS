"use client";
import { Button, Input } from "@/components/ui";

export type EditLine = { kind: "part" | "labour" | "other"; description: string; qty: number; unitPrice: number };

/** Quote line items (parts + labour). Later: parts and prices from the ERP catalogue. */
export function LinesEditor({ lines, onChange }: { lines: EditLine[]; onChange: (l: EditLine[]) => void }) {
  const set = (i: number, patch: Partial<EditLine>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const total = lines.reduce((a, l) => a + (l.qty || 0) * (l.unitPrice || 0), 0);
  return (
    <div className="flex flex-col gap-2">
      {lines.map((l, i) => (
        <div key={i} className="grid items-center gap-2" style={{ gridTemplateColumns: "92px 1fr 56px 84px 36px" }}>
          <select className="input" value={l.kind} onChange={(e) => set(i, { kind: e.target.value as EditLine["kind"] })} aria-label="Type">
            <option value="part">Part</option><option value="labour">Labour</option><option value="other">Other</option>
          </select>
          <Input value={l.description} onChange={(e) => set(i, { description: e.target.value })} placeholder="e.g. Wheel replacement" aria-label="Description" />
          <Input type="number" min={1} value={l.qty} onChange={(e) => set(i, { qty: Number(e.target.value) })} aria-label="Qty" className="num" />
          <Input type="number" min={0} value={l.unitPrice} onChange={(e) => set(i, { unitPrice: Number(e.target.value) })} aria-label="Price AED" className="num" />
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Remove line" onClick={() => onChange(lines.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      <div className="flex items-center justify-between">
        <Button type="button" variant="secondary" size="sm" onClick={() => onChange([...lines, { kind: "part", description: "", qty: 1, unitPrice: 0 }])}>+ Add line</Button>
        <span className="font-semibold num">Total {total.toLocaleString("en-US")} AED</span>
      </div>
    </div>
  );
}
