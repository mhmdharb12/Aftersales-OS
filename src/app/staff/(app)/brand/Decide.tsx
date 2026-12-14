"use client";
import { useState } from "react";
import { Button, Input, Segmented } from "@/components/ui";
import { useAct } from "@/components/staff/useAct";
import { decide } from "./actions";

export function Decide({ claimId }: { claimId: string }) {
  const { act, pending, error } = useAct();
  const [mode, setMode] = useState<"approve" | "reject" | "info">("approve");
  const [text, setText] = useState("");
  return (
    <div className="flex flex-col gap-3">
      <Segmented value={mode} onChange={setMode} options={[{ value: "approve", label: "Approve" }, { value: "reject", label: "Reject" }, { value: "info", label: "Ask for info" }]} />
      <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={mode === "approve" ? "Note (optional)" : mode === "reject" ? "Reason, e.g. impact damage, not a manufacturing defect" : "What do you need to see?"} />
      <Button size="lg" block variant={mode === "approve" ? "success" : mode === "reject" ? "danger" : "secondary"} disabled={pending || (mode !== "approve" && !text)} onClick={() => act(() => decide(claimId, mode, text), () => setText(""))}>
        {mode === "approve" ? "Approve warranty repair" : mode === "reject" ? "Reject claim" : "Send question"}
      </Button>
      {error && <p className="body-sm" style={{ color: "var(--danger)" }}>{error}</p>}
    </div>
  );
}
