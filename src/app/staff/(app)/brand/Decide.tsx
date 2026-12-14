"use client";
import { useState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { useAct } from "@/components/staff/useAct";
import { decide } from "./actions";

/** Canvas B1: the repair is already done; the brand approves reimbursement, rejects with a reason, or asks a question. */
export function Decide({ claimId }: { claimId: string }) {
  const { act, pending, error } = useAct();
  const [reason, setReason] = useState("");
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <Button size="lg" block variant="success" disabled={pending} onClick={() => act(() => decide(claimId, "approve", ""))}>Approve · reimburse the repair</Button>
      <hr className="divider" />
      <Field label="Reject reason" hint="Shared with Jashanmal only. The client is not affected.">
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason, e.g. impact damage, not a manufacturing defect" />
      </Field>
      <Button size="lg" block variant="danger" disabled={pending || !reason.trim()} onClick={() => act(() => decide(claimId, "reject", reason), () => setReason(""))}>Reject with reason</Button>
      {asking ? (
        <div className="flex flex-col gap-2">
          <Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="What do you need to see?" autoFocus />
          <Button variant="secondary" block disabled={pending || !question.trim()} onClick={() => act(() => decide(claimId, "info", question), () => setQuestion(""))}>Send question</Button>
        </div>
      ) : (
        <Button variant="ghost" block onClick={() => setAsking(true)}>Ask Jashanmal for more info</Button>
      )}
      {error && <p className="body-sm" style={{ color: "var(--danger)" }}>{error}</p>}
    </div>
  );
}
