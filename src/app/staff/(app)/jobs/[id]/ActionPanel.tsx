"use client";
import { useState } from "react";
import { Button, Card, Field, Input, OtpInput, Segmented, StatusPill } from "@/components/ui";
import { PhotoInput } from "@/components/staff/PhotoInput";
import { LinesEditor, type EditLine } from "@/components/staff/LinesEditor";
import { useAct } from "@/components/staff/useAct";
import * as A from "./actions";

export type PanelData = {
  jobId: string;
  number: string;
  status: string;
  role: string;
  triagePath: string | null;
  findings: string | null;
  draftLines: EditLine[];
  claim: { state: string; reason: string | null } | null;
  amountDue: number | null;
  escalations: { id: string; reason: string; note: string | null }[];
};

const OPEN = (s: string) => !["collected", "cancelled"].includes(s);
const COLLECTABLE = ["ready", "quote_declined", "not_repairable"];

function Err({ e }: { e: string | null }) {
  return e ? <p className="body-sm" style={{ color: "var(--danger)" }}>{e}</p> : null;
}

/** What the signed-in role can do next on this job. Each block maps to a scene of the demo script. */
export function ActionPanel(p: PanelData) {
  const tech = ["technician", "supervisor", "admin"].includes(p.role);
  const sup = ["supervisor", "store_manager", "admin"].includes(p.role);
  const desk = ["advisor", "supervisor", "store_manager", "admin"].includes(p.role);
  const blocks = [
    tech && <TechBlock key="t" {...p} />,
    sup && <SupervisorBlock key="s" {...p} />,
    desk && <DeskBlock key="d" {...p} />,
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-4">
      {blocks}
      {sup && p.escalations.length > 0 && <Escalations {...p} />}
      {OPEN(p.status) && <NoteBlock jobId={p.jobId} />}
    </div>
  );
}

function TechBlock(p: PanelData) {
  const { act, pending, error } = useAct();
  const [findings, setFindings] = useState(p.findings ?? "");
  const [photos, setPhotos] = useState<string[]>([]);
  const [lines, setLines] = useState<EditLine[]>(p.draftLines);
  const [note, setNote] = useState("");
  const [part, setPart] = useState("");
  const [date, setDate] = useState("");
  const [esc, setEsc] = useState<"needs_approval" | "needs_part" | "unsure_diagnosis" | "other">("unsure_diagnosis");
  const [escNote, setEscNote] = useState("");
  const s = p.status;

  let body: React.ReactNode = null;
  if (["checked_in", "triage", "on_hold"].includes(s)) {
    body = <Button size="lg" block disabled={pending} onClick={() => act(() => A.startInspection(p.jobId))}>Start inspection (M05)</Button>;
  } else if (s === "inspecting" || s === "warranty_rejected") {
    body = p.findings && s === "inspecting" ? (
      <p className="body-sm muted">Findings sent to the line manager. You&apos;ll be told when it&apos;s approved for repair.</p>
    ) : (
      <>
        <Field label="Findings"><textarea className="textarea" rows={3} value={findings} onChange={(e) => setFindings(e.target.value)} placeholder="What's wrong and why" /></Field>
        <Field label="Photos"><PhotoInput jobId={p.jobId} value={photos} onChange={setPhotos} /></Field>
        <Field label="Parts and labour (to price it)" hint="Optional for warranty jobs. The line manager approves the quote."><LinesEditor lines={lines} onChange={setLines} /></Field>
        <Button size="lg" block disabled={pending} onClick={() => act(() => A.submitFindings(p.jobId, findings, photos, lines))}>Send to line manager</Button>
      </>
    );
  } else if (["paid", "warranty_approved", "qa_failed", "awaiting_parts"].includes(s)) {
    body = (
      <>
        <Button size="lg" block disabled={pending} onClick={() => act(() => A.startRepair(p.jobId))}>Start repair (M15)</Button>
        {s !== "awaiting_parts" && (
          <details className="inset">
            <summary className="body-sm font-semibold">Waiting for a part?</summary>
            <div className="mt-3 flex flex-col gap-2">
              <Input value={part} onChange={(e) => setPart(e.target.value)} placeholder="Part, e.g. wheel assembly" />
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <Button variant="secondary" disabled={pending || !part || !date} onClick={() => act(() => A.awaitingParts(p.jobId, part, date))}>Mark awaiting parts (M13)</Button>
            </div>
          </details>
        )}
      </>
    );
  } else if (s === "repairing") {
    body = (
      <>
        <Field label="Repair notes"><textarea className="textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What you did" /></Field>
        <Field label="After photos"><PhotoInput jobId={p.jobId} value={photos} onChange={setPhotos} /></Field>
        <Button size="lg" variant="success" block disabled={pending} onClick={() => act(() => A.repairDone(p.jobId, note, photos))}>Repair done (M16)</Button>
      </>
    );
  }
  if (!body && !OPEN(s)) return null;
  return (
    <Card className="flex flex-col gap-3">
      <span className="eyebrow">Technician</span>
      {body ?? <p className="body-sm muted">Nothing to do on this job right now.</p>}
      <Err e={error} />
      {OPEN(s) && (
        <details>
          <summary className="body-sm font-semibold">Escalate to line manager</summary>
          <div className="mt-3 flex flex-col gap-2">
            <select className="input" value={esc} onChange={(e) => setEsc(e.target.value as typeof esc)}>
              <option value="unsure_diagnosis">Unsure of diagnosis</option><option value="needs_approval">Needs approval</option>
              <option value="needs_part">Needs a part</option><option value="other">Other</option>
            </select>
            <Input value={escNote} onChange={(e) => setEscNote(e.target.value)} placeholder="What do you need?" />
            <Button variant="secondary" disabled={pending || !escNote} onClick={() => act(() => A.escalate(p.jobId, esc, escNote), () => setEscNote(""))}>Escalate</Button>
          </div>
        </details>
      )}
    </Card>
  );
}

function SupervisorBlock(p: PanelData) {
  const { act, pending, error } = useAct();
  const [choice, setChoice] = useState<"claim" | "quote">(p.triagePath === "C" ? "quote" : "claim");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<EditLine[]>(p.draftLines.length ? p.draftLines : [{ kind: "part", description: "", qty: 1, unitPrice: 0 }]);
  const [checks, setChecks] = useState<string[]>([]);
  const [failNote, setFailNote] = useState("");
  const [nrReason, setNrReason] = useState("");
  const s = p.status;
  const QA = ["Works as expected", "No new damage, shell intact", "Accessories returned", "Cleaned, after-photos taken"];

  let body: React.ReactNode = null;
  if (s === "inspecting" || ((s === "checked_in" || s === "triage") && p.triagePath !== "A")) {
    body = (
      <>
        <h3 className="h3">{p.findings ? "Send to the brand or quote the client?" : "Waiting for the technician's findings"}</h3>
        <Segmented value={choice} onChange={setChoice} options={[{ value: "claim", label: "Warranty claim" }, { value: "quote", label: "Paid quote" }]} />
        {choice === "claim" ? (
          <>
            <Field label="Note to the brand"><textarea className="textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Photos, invoice and findings are attached automatically." /></Field>
            <Button size="lg" block disabled={pending} onClick={() => act(() => A.sendClaim(p.jobId, note))}>Send claim (M06 to client)</Button>
          </>
        ) : (
          <>
            <LinesEditor lines={lines} onChange={setLines} />
            <Button size="lg" block disabled={pending} onClick={() => act(() => A.approveAndSendQuote(p.jobId, lines))}>Approve and send quote (M09)</Button>
          </>
        )}
      </>
    );
  } else if (s === "warranty_rejected") {
    body = (
      <>
        <div className="inset body-sm" style={{ background: "var(--warning-bg)" }}><b>Brand rejected:</b> {p.claim?.reason}</div>
        <LinesEditor lines={lines} onChange={setLines} />
        <Button size="lg" block disabled={pending} onClick={() => act(() => A.approveAndSendQuote(p.jobId, lines))}>Approve and send quote (M09)</Button>
      </>
    );
  } else if (s === "brand_needs_info") {
    body = (
      <>
        <div className="inset body-sm"><b>Brand asks:</b> {p.claim?.reason}</div>
        <textarea className="textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Your answer to the brand" />
        <Button size="lg" block disabled={pending || !note} onClick={() => act(() => A.replyToBrand(p.jobId, note))}>Send to brand</Button>
      </>
    );
  } else if (s === "repair_done" || s === "quality_check") {
    body = (
      <>
        <h3 className="h3">Quality check</h3>
        {QA.map((q) => (
          <label key={q} className="check"><input type="checkbox" checked={checks.includes(q)} onChange={(e) => setChecks(e.target.checked ? [...checks, q] : checks.filter((x) => x !== q))} />{q}</label>
        ))}
        <Input value={failNote} onChange={(e) => setFailNote(e.target.value)} placeholder="If it fails: what's wrong" />
        <div className="grid grid-cols-2 gap-2">
          <Button variant="danger" size="lg" disabled={pending} onClick={() => act(() => A.qaFail(p.jobId, failNote))}>Fail · back to repair</Button>
          <Button variant="success" size="lg" disabled={pending || checks.length < QA.length} onClick={() => act(() => A.qaPass(p.jobId, checks))}>Pass · Ready (M18)</Button>
        </div>
      </>
    );
  } else if (s === "claim_sent") {
    body = <p className="body-sm muted">Waiting for the brand&apos;s decision. They get reminders automatically as the SLA runs down.</p>;
  } else if (s === "quote_sent") {
    body = <p className="body-sm muted">Waiting for the client to approve the quote. M10 reminders go out automatically.</p>;
  }
  if (!body) return null;
  return (
    <Card className="flex flex-col gap-3" style={{ borderRadius: 20 }}>
      <span className="eyebrow">Line manager</span>
      {body}
      <Err e={error} />
      {OPEN(s) && !COLLECTABLE.includes(s) && (
        <details>
          <summary className="body-sm subtle">Not repairable?</summary>
          <div className="mt-2 flex gap-2">
            <Input value={nrReason} onChange={(e) => setNrReason(e.target.value)} placeholder="Reason (client sees it)" />
            <Button variant="secondary" disabled={pending || !nrReason} onClick={() => act(() => A.notRepairable(p.jobId, nrReason))}>Confirm</Button>
          </div>
        </details>
      )}
    </Card>
  );
}

function DeskBlock(p: PanelData) {
  const { act, pending, error } = useAct();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [override, setOverride] = useState("");
  const s = p.status;
  if (s === "quote_approved" && p.amountDue != null) {
    return (
      <Card className="flex flex-col gap-3">
        <span className="eyebrow">Front desk · payment</span>
        <div className="h2 num">{p.amountDue.toLocaleString("en-US")} AED</div>
        <p className="body-sm muted">The client can pay with the link on WhatsApp, or here at the counter.</p>
        <Button size="lg" block variant="success" disabled={pending} onClick={() => act(() => A.counterPayment(p.jobId))}>Paid at the counter (M20)</Button>
        <Err e={error} />
      </Card>
    );
  }
  if (!COLLECTABLE.includes(s)) return null;
  return (
    <Card className="flex flex-col gap-3" style={{ borderRadius: 20 }}>
      <span className="eyebrow">Front desk · collection</span>
      <StatusPill status={s as never} />
      {!sent ? (
        <Button size="lg" block disabled={pending} onClick={() => act(() => A.sendCollectionCode(p.jobId), () => setSent(true))}>Send collection code (M21)</Button>
      ) : (
        <>
          <p className="body-sm">Ask the client to read the 6-digit code from WhatsApp.</p>
          <OtpInput value={code} onChange={setCode} autoFocus />
          <Button size="lg" block variant="success" disabled={pending || code.length < 6} onClick={() => act(() => A.collect(p.jobId, code))}>Hand over and close (M22)</Button>
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => act(() => A.sendCollectionCode(p.jobId))}>Send a new code</Button>
        </>
      )}
      <Err e={error} />
      {["supervisor", "store_manager", "admin"].includes(p.role) && (
        <details>
          <summary className="body-sm subtle">Release without code (line manager)</summary>
          <div className="mt-2 flex gap-2">
            <Input value={override} onChange={(e) => setOverride(e.target.value)} placeholder="Reason" />
            <Button variant="secondary" disabled={pending || !override} onClick={() => act(() => A.collect(p.jobId, null, override))}>Release</Button>
          </div>
        </details>
      )}
    </Card>
  );
}

function Escalations(p: PanelData) {
  const { act, pending, error } = useAct();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  return (
    <Card className="flex flex-col gap-3">
      <span className="eyebrow">Open escalations</span>
      {p.escalations.map((e) => (
        <div key={e.id} className="inset flex flex-col gap-2">
          <div className="body-sm"><b>{e.reason.replace(/_/g, " ")}:</b> {e.note}</div>
          <div className="flex gap-2">
            <Input value={answers[e.id] ?? ""} onChange={(ev) => setAnswers({ ...answers, [e.id]: ev.target.value })} placeholder="Answer the technician" />
            <Button variant="secondary" disabled={pending || !answers[e.id]} onClick={() => act(() => A.resolveEscalation(e.id, answers[e.id]))}>Resolve</Button>
          </div>
        </div>
      ))}
      <Err e={error} />
    </Card>
  );
}

function NoteBlock({ jobId }: { jobId: string }) {
  const { act, pending, error } = useAct();
  const [note, setNote] = useState("");
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); act(() => A.addNote(jobId, note), () => setNote("")); }}>
      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Internal note (staff only)" />
      <Button type="submit" variant="secondary" disabled={pending || !note}>Add</Button>
      <Err e={error} />
    </form>
  );
}
