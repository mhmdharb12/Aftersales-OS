"use client";
import { useState } from "react";
import { Button, Field, Input, Need } from "@/components/ui";
import { PhotoInput } from "@/components/staff/PhotoInput";
import { useAct } from "@/components/staff/useAct";
import { decide } from "./actions";

/** Canvas B1: the repair is already done; the brand approves reimbursement, rejects with a reason, or asks a question. */
export function Decide({ claimId, jobId }: { claimId: string; jobId: string }) {
  const { act, pending, error } = useAct();
  const [reason, setReason] = useState("");
  const [question, setQuestion] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const clear = () => { setReason(""); setQuestion(""); setPhotos([]); };
  return (
    <div className="flex flex-col gap-3">
      <Button size="lg" block variant="success" className="btn-2l" disabled={pending} onClick={() => act(() => decide(claimId, "approve", ""), undefined, "done")}>
        <span>Approve</span><small>reimburse the repair</small>
      </Button>
      <hr className="divider" />
      <Field label="Reject reason" hint="Shared with Jashanmal only. The client is not affected.">
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason, e.g. impact damage, not a manufacturing defect" />
      </Field>
      <PhotoInput jobId={jobId} value={photos} onChange={setPhotos} label="Add image" max={4} />
      <Button size="lg" block variant="danger" disabled={pending || !reason.trim()} onClick={() => act(() => decide(claimId, "reject", reason, photos), clear, "success")}>Reject with reason</Button>
      {!reason.trim() && <Need>Write the reason to reject.</Need>}
      {asking ? (
        <div className="flex flex-col gap-2">
          <Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="What do you need to see?" autoFocus />
          <Button variant="secondary" block disabled={pending || !question.trim()} onClick={() => act(() => decide(claimId, "info", question, photos), clear, "success")}>Send question</Button>
          {!question.trim() && <Need>Write your question.</Need>}
        </div>
      ) : (
        <Button variant="ghost" block onClick={() => setAsking(true)}>Ask Jashanmal for more info</Button>
      )}
      {error && <p className="body-sm" style={{ color: "var(--danger)" }}>{error}</p>}
    </div>
  );
}
