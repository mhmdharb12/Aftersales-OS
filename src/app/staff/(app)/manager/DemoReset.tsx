"use client";
import { useState } from "react";
import { Button, Input } from "@/components/ui";
import { useAct } from "@/components/staff/useAct";
import { resetDemoData } from "./actions";

/** Clears all demo jobs, clients, bookings and messages between rehearsals. Catalogue and staff stay. */
export function DemoReset() {
  const { act, pending, error } = useAct();
  const [text, setText] = useState("");
  return (
    <details className="card">
      <summary className="font-semibold">Demo controls</summary>
      <p className="body-sm muted mt-2">Clear all jobs, clients, bookings and messages before a rehearsal. Brands, staff, templates and SLA rules stay.</p>
      <div className="mt-3 flex gap-2">
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type RESET" />
        <Button variant="danger" disabled={pending || text !== "RESET"} onClick={() => act(() => resetDemoData(text), () => setText(""), "done")}>Reset demo data</Button>
      </div>
      {text !== "RESET" && <p className="need-hint mt-2" style={{ textAlign: "start" }}>Type RESET in capitals to enable the button.</p>}
      {error && <p className="body-sm" style={{ color: "var(--danger)" }}>{error}</p>}
    </details>
  );
}
