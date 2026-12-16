"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, ButtonLink, Card, DoneDialog, Field, Icon, Input, Need, OtpInput, StatusPill, type Done } from "@/components/ui";
import { PhotoInput } from "@/components/staff/PhotoInput";
import { PartsPicker, type CatalogPart, type EditLine } from "@/components/staff/PartsPicker";
import { useAct } from "@/components/staff/useAct";
import { AREA_OWNER, canAct, type ActArea } from "@/lib/domain/roles";
import * as A from "./actions";

export type PanelData = {
  jobId: string;
  number: string;
  status: string;
  role: string;
  triagePath: string | null;
  underWarranty: boolean | null;
  faultCovered: boolean | null;
  quickFix: boolean;
  findings: string | null;
  draftLines: EditLine[];
  parts: CatalogPart[];
  claim: { state: string; reason: string | null } | null;
  amountDue: number | null;
  escalations: { id: string; note: string | null; reason: string }[];
  /** What the line manager wrote when the job failed QA. */
  qaNote: string | null;
  /** Questions the technician asked and the line manager's answers. */
  answers: { question: string; answer: string | null }[];
  /** Parts for this repair: approved quote lines, or the warranty parts list. */
  repairParts: { description: string; qty: number; kind: string }[];
};

const OPEN = (s: string) => !["collected", "cancelled"].includes(s);
const COLLECTABLE = ["ready", "quote_declined", "not_repairable"];

function Err({ e }: { e: string | null }) {
  return e ? <p className="body-sm" style={{ color: "var(--danger)" }}>{e}</p> : null;
}

/** Whose step the job is waiting on, so a viewer can see who acts next. */
function ownerOf(status: string): ActArea | null {
  if (["checked_in", "triage", "on_hold", "inspecting", "warranty_approved", "paid", "qa_failed", "awaiting_parts", "repairing"].includes(status)) return "workshop";
  if (["inspected", "repair_done", "quality_check"].includes(status)) return "line";
  if (["quote_approved", ...COLLECTABLE].includes(status)) return "desk";
  return null;
}

/**
 * What the signed-in role can do next on this job. Each role acts only on its own steps; the
 * line manager and store manager can open any job to view it (admin can do everything).
 */
export function ActionPanel(p: PanelData) {
  const tech = canAct(p.role, "workshop");
  const sup = canAct(p.role, "line");
  const desk = canAct(p.role, "desk");
  const owner = ownerOf(p.status);
  const viewOnly = owner && !canAct(p.role, owner) && OPEN(p.status);
  return (
    <div className="flex flex-col gap-4">
      {sup && p.escalations.length > 0 && <Questions {...p} />}
      {sup && <SupervisorBlock {...p} />}
      {tech && <TechBlock {...p} />}
      {desk && <DeskBlock {...p} />}
      {canAct(p.role, "release") && !desk && COLLECTABLE.includes(p.status) && <ReleaseBlock {...p} />}
      {viewOnly && (
        <Card className="flex flex-col gap-1">
          <span className="eyebrow">View only</span>
          <p className="body-sm muted">This step is done by {AREA_OWNER[owner]}. You can follow the job here; the buttons are on their screen.</p>
        </Card>
      )}
      {OPEN(p.status) && <NoteBlock jobId={p.jobId} />}
    </div>
  );
}

/** Clear "done" screen after a technician hands a job on, with where to go next. */
function Handed({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-2 text-center">
      <span className="flex items-center justify-center rounded-full" style={{ width: 56, height: 56, background: "var(--success-bg)", color: "var(--success)" }}><Icon name="check" size={28} /></span>
      <div className="h3">{title}</div>
      <p className="body-sm muted" style={{ maxWidth: 320 }}>{text}</p>
      <div className="grid w-full gap-2">
        <ButtonLink href="/staff/technician" size="lg" block>Tap the next tag</ButtonLink>
        <ButtonLink href="/staff/technician" variant="secondary" size="lg" block>Back to my jobs</ButtonLink>
      </div>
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
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState(false);
  const [askCover, setAskCover] = useState(false);
  const [nr, setNr] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const nrOpen = p.escalations.some((e) => e.reason === "not_repairable");
  const deskCovered = p.underWarranty === true && p.faultCovered === true;
  const s = p.status;
  const covered = p.faultCovered === true;

  let title = "Technician";
  let body: React.ReactNode = null;
  if (["checked_in", "triage", "on_hold"].includes(s)) {
    body = (
      <>
        {p.quickFix && <p className="body-sm"><StatusPill tone="warning">Client waiting</StatusPill> Quick fix: the client is waiting on site.</p>}
        <Button size="lg" block disabled={pending} onClick={() => act(() => A.startInspection(p.jobId), undefined, "start")}>Start inspection</Button>
      </>
    );
  } else if (s === "inspecting") {
    title = "Your inspection";
    body = (
      <>
        <Field label="Findings"><textarea className="textarea" rows={3} value={findings} onChange={(e) => setFindings(e.target.value)} placeholder="What's wrong and why" /></Field>
        <Field label="Photos"><PhotoInput jobId={p.jobId} value={photos} onChange={setPhotos} /></Field>
        <Field label="Parts needed" hint="Pick from this product's parts. Labour is added with each part.">
          <PartsPicker catalogue={p.parts} lines={lines} onChange={setLines} />
        </Field>
        {deskCovered && (
          <label className="check body-sm"><input type="checkbox" checked={askCover} onChange={(e) => setAskCover(e.target.checked)} />The fault doesn&apos;t look covered: let the line manager decide</label>
        )}
        <Button size="lg" block disabled={pending || !findings.trim()} onClick={() => act(() => A.submitFindings(p.jobId, findings, photos, lines, askCover), () => setDone(deskCovered && !askCover
          ? { title: "Free repair can start", text: `${p.number} is covered by warranty, nothing else to wait for.`, action: { label: "Start repairing", run: () => act(() => A.startRepair(p.jobId), () => setDone(null), "start") }, go: { label: "Tap the next tag", href: "/staff/technician" } }
          : { title: "Sent to the line manager", text: `${p.number} is now "Inspection done" and the client has been told. You'll get an alert when it's cleared for repair.`, go: { label: "Tap the next tag", href: "/staff/technician" } }), "done")}>
          {deskCovered && !askCover ? "Done · start the free repair" : "Send to line manager"}
        </Button>
        {!findings.trim() && <Need>Write your findings first.</Need>}
      </>
    );
  } else if (s === "inspected") {
    body = <Handed title="Sent to the line manager" text={`${p.number} is now "Inspection done" and the client has been told on WhatsApp. You'll get a notification when it's cleared for repair.`} />;
  } else if (s === "qa_failed") {
    title = "Fix after QA";
    body = (
      <>
        <div className="inset body-sm" style={{ borderInlineStart: "3px solid var(--danger)" }}>
          <div className="font-semibold" style={{ color: "var(--danger)" }}>Failed the quality check</div>
          <div className="mt-1">{p.qaNote || "The line manager sent it back."}</div>
        </div>
        <Field label="What you fixed"><textarea className="textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Re-seated the wheel, tested again" /></Field>
        <Field label="Photos"><PhotoInput jobId={p.jobId} value={photos} onChange={setPhotos} /></Field>
        <Button size="lg" variant="success" block disabled={pending || !note.trim()} onClick={() => act(() => A.repairDone(p.jobId, note, photos), () => setDone({ title: "Back to quality check", text: `The line manager checks ${p.number} again. The client isn't messaged twice.`, go: { label: "Tap the next tag", href: "/staff/technician" } }), "done")}>Fixed · send back to QA</Button>
        {!note.trim() && <Need>Write what you fixed.</Need>}
      </>
    );
  } else if (["paid", "warranty_approved", "awaiting_parts"].includes(s)) {
    title = covered ? "Covered by warranty · free repair" : "Paid · ready to repair";
    body = (
      <>
        {s === "awaiting_parts" && <p className="body-sm muted">Paused, waiting for a part. Start the repair when it arrives.</p>}
        <PartsToFit parts={p.repairParts} />
        <Button size="lg" block disabled={pending} onClick={() => act(() => A.startRepair(p.jobId), undefined, "start")}>{s === "awaiting_parts" ? "Part arrived · start repair" : "Start repair"}</Button>
        {s !== "awaiting_parts" && (
          <details className="inset">
            <summary className="body-sm font-semibold">Waiting for a part?</summary>
            <div className="mt-3 flex flex-col gap-2">
              <Input value={part} onChange={(e) => setPart(e.target.value)} placeholder="Part, e.g. wheel assembly" />
              <Field label="Expected on"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
              <Button variant="secondary" block disabled={pending || !part || !date} onClick={() => act(() => A.awaitingParts(p.jobId, part, date), undefined, "success")}>Pause: waiting for this part</Button>
              {(!part || !date) && <Need>Add the part and the expected date.</Need>}
              <span className="body-sm subtle">The client is told the expected date on WhatsApp.</span>
            </div>
          </details>
        )}
      </>
    );
  } else if (s === "repairing") {
    title = "Repairing";
    body = (
      <>
        <PartsToFit parts={p.repairParts} />
        <Field label="Repair notes"><textarea className="textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What you did" /></Field>
        <Field label="After photos"><PhotoInput jobId={p.jobId} value={photos} onChange={setPhotos} /></Field>
        <Button size="lg" variant="success" block disabled={pending} onClick={() => act(() => A.repairDone(p.jobId, note, photos), () => setDone({ title: "Sent for quality check", text: `The line manager checks ${p.number} next. If it fails, it comes back to you.`, go: { label: "Tap the next tag", href: "/staff/technician" } }), "done")}>Repair done</Button>
      </>
    );
  } else if (s === "repair_done" || s === "quality_check") {
    body = <Handed title="Sent for quality check" text={`The line manager checks ${p.number} next. If it fails, it comes back to you.`} />;
  }
  // The line manager sees the technician block only when there is technician work to do.
  if (!body) return null;
  const canAsk = OPEN(s) && !["inspected", "repair_done", "quality_check", ...COLLECTABLE].includes(s) && p.role === "technician";
  return (
    <Card className="flex flex-col gap-3">
      <DoneDialog done={done} onClose={() => setDone(null)} />
      <span className="eyebrow">{title}</span>
      {body ?? <p className="body-sm muted">Nothing to do on this job right now.</p>}
      <Err e={error} />
      {p.answers.length > 0 && (
        <div className="flex flex-col gap-2">
          {p.answers.map((a, i) => (
            <div key={i} className="inset body-sm">
              <div className="muted">You asked: {a.question}</div>
              <div className="mt-1">{a.answer ? <><b>Line manager:</b> {a.answer}</> : <span className="subtle">Waiting for the answer…</span>}</div>
            </div>
          ))}
        </div>
      )}
      {canAsk && (nrOpen ? <p className="inset body-sm">Sent as <b>not repairable</b>. Waiting for the line manager to approve.</p> : (
        <details>
          <summary className="body-sm font-semibold">Can&apos;t be repaired?</summary>
          <div className="mt-3 flex flex-col gap-2">
            <textarea className="textarea" rows={2} value={nr} onChange={(e) => setNr(e.target.value)} placeholder="Why, e.g. Shell cracked through, no replacement part for this model" />
            <span className="body-sm subtle">The line manager approves it first. Then the client is told this reason.</span>
            <Button variant="secondary" block disabled={pending || !nr.trim()} onClick={() => act(() => A.proposeNotRepairable(p.jobId, nr), () => setDone({ title: "Sent to the line manager", text: `Once they approve, ${p.number} goes back to the client at no charge.`, go: { label: "Tap the next tag", href: "/staff/technician" } }), "success")}>Send: not repairable</Button>
            {!nr.trim() && <Need>Write the reason.</Need>}
          </div>
        </details>
      ))}
      {canAsk && (
        asked ? <p className="body-sm muted">Question sent. The answer appears in your notifications.</p> : (
          <details>
            <summary className="body-sm font-semibold">Ask the line manager</summary>
            <div className="mt-3 flex flex-col gap-2">
              <textarea className="textarea" rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. Is a cracked shell covered on this model?" />
              <Button variant="secondary" block disabled={pending || !question.trim()} onClick={() => act(() => A.askManager(p.jobId, question), () => { setQuestion(""); setAsked(true); setDone({ title: "Question sent", text: "The line manager's answer shows on this job and in your alerts.", go: { label: "Tap the next tag", href: "/staff/technician" } }); }, "success")}>Send question</Button>
              {!question.trim() && <Need>Write your question.</Need>}
            </div>
          </details>
        )
      )}
    </Card>
  );
}

function SupervisorBlock(p: PanelData) {
  const { act: run, pending, error } = useAct();
  const router = useRouter();
  // After a decision the line manager goes straight back to the board for the next one.
  const act = (fn: Parameters<typeof run>[0], after?: () => void, sound?: Parameters<typeof run>[2]) => run(fn, () => { after?.(); router.push("/staff/supervisor"); }, sound);
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<EditLine[]>(p.draftLines);
  const [checks, setChecks] = useState<string[]>([]);
  const [failNote, setFailNote] = useState("");
  const [nrReason, setNrReason] = useState("");
  const [brandNote, setBrandNote] = useState("");
  const [brandPhotos, setBrandPhotos] = useState<string[]>([]);
  const s = p.status;
  const QA = ["Works as expected", "No new damage, shell intact", "Accessories returned", "Cleaned, after-photos taken"];

  let body: React.ReactNode = null;
  if (s === "inspected") {
    body = (
      <>
        <h3 className="h3">{p.underWarranty ? "Covered by warranty, or quote the client?" : "Price and send the quote"}</h3>
        {p.underWarranty && <p className="body-sm muted">Under warranty{p.faultCovered === null ? ", the desk wasn't sure the fault is covered" : p.faultCovered ? ", the desk thinks the fault is covered" : ""}. If covered, the repair starts now and the brand claim is filed after QA.</p>}
        <Field label="Parts and labour"><PartsPicker catalogue={p.parts} lines={lines} onChange={setLines} canPrice /></Field>
        {p.underWarranty && (
          <>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" />
            <Button size="lg" variant="success" block disabled={pending} onClick={() => act(() => A.coverByWarranty(p.jobId, lines, note), undefined, "done")}>Covered by warranty · repair free</Button>
          </>
        )}
        <Button size="lg" variant={p.underWarranty ? "secondary" : "primary"} block disabled={pending || !lines.length} onClick={() => act(() => A.approveAndSendQuote(p.jobId, lines), undefined, "done")}>
          {p.underWarranty ? "Not covered · send quote to client" : "Approve and send quote"}
        </Button>
        {!lines.length && <Need>Add at least one part to send a quote.</Need>}
      </>
    );
  } else if (["checked_in", "triage", "inspecting"].includes(s)) {
    body = <p className="body-sm muted">Waiting for the technician&apos;s findings. You decide once the inspection is done.</p>;
  } else if (s === "repair_done" || s === "quality_check") {
    body = (
      <>
        <h3 className="h3">Quality check</h3>
        {QA.map((q) => (
          <label key={q} className="check"><input type="checkbox" checked={checks.includes(q)} onChange={(e) => setChecks(e.target.checked ? [...checks, q] : checks.filter((x) => x !== q))} />{q}</label>
        ))}
        <Button variant="success" size="lg" block disabled={pending || checks.length < QA.length} onClick={() => act(() => A.qaPass(p.jobId, checks), undefined, "done")}>Pass · ready for collection</Button>
        {checks.length < QA.length && <Need>Tick all {QA.length} checks to pass.</Need>}
        <details className="inset">
          <summary className="body-sm font-semibold">Failed? Send it back</summary>
          <div className="mt-3 flex flex-col gap-2">
            <Input value={failNote} onChange={(e) => setFailNote(e.target.value)} placeholder="What's wrong" />
            <Button variant="danger" block disabled={pending || !failNote.trim()} onClick={() => act(() => A.qaFail(p.jobId, failNote), undefined, "alert")}>Fail · back to repair</Button>
            {!failNote.trim() && <Need>Say what&apos;s wrong.</Need>}
          </div>
        </details>
        {p.faultCovered && <p className="body-sm subtle">Passing files the warranty claim with the brand automatically.</p>}
      </>
    );
  } else if (s === "quote_sent") {
    body = <p className="body-sm muted">Waiting for the client to approve the quote. Reminders go out automatically.</p>;
  }
  const brandAsks = p.claim?.state === "needs_info";
  if (!body && !brandAsks) return null;
  return (
    <Card className="flex flex-col gap-3" style={{ borderRadius: 20 }}>
      <span className="eyebrow">Line manager</span>
      {brandAsks && (
        <div className="flex flex-col gap-2">
          <div className="inset body-sm"><b>Brand asks about the claim:</b> {p.claim?.reason}</div>
          <textarea className="textarea" rows={2} value={brandNote} onChange={(e) => setBrandNote(e.target.value)} placeholder="Your answer to the brand" />
          <PhotoInput jobId={p.jobId} value={brandPhotos} onChange={setBrandPhotos} label="Add image" max={4} />
          <Button block disabled={pending || !brandNote.trim()} onClick={() => act(() => A.replyToBrand(p.jobId, brandNote, brandPhotos), () => { setBrandNote(""); setBrandPhotos([]); }, "success")}>Send to brand</Button>
          {!brandNote.trim() && <Need>Write your answer to the brand.</Need>}
        </div>
      )}
      {body}
      <Err e={error} />
      {body && OPEN(s) && !COLLECTABLE.includes(s) && (
        <details>
          <summary className="body-sm subtle">Not repairable?</summary>
          <div className="mt-2 flex flex-col gap-2">
            <Input value={nrReason} onChange={(e) => setNrReason(e.target.value)} placeholder="Reason (client sees it)" />
            <Button variant="secondary" block disabled={pending || !nrReason} onClick={() => act(() => A.notRepairable(p.jobId, nrReason), undefined, "success")}>Confirm not repairable</Button>
            {!nrReason && <Need>Write the reason the client will see.</Need>}
          </div>
        </details>
      )}
    </Card>
  );
}

function DeskBlock(p: PanelData) {
  const { act, pending, error } = useAct();
  const [done, setDone] = useState<Done | null>(null);
  const handedOver = () => setDone({ title: "Handed over", text: `${p.number} is closed. The client gets a thank-you and the feedback link on WhatsApp.`, go: { label: "Back to the queue", href: "/staff/advisor" }, stay: "Stay on this job" });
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
        <Button size="lg" block variant="success" disabled={pending} onClick={() => act(() => A.counterPayment(p.jobId), undefined, "success")}>Paid at the counter</Button>
        <Err e={error} />
      </Card>
    );
  }
  if (!COLLECTABLE.includes(s)) return <DoneDialog done={done} onClose={() => setDone(null)} />;
  return (
    <Card className="flex flex-col gap-3" style={{ borderRadius: 20 }}>
      <span className="eyebrow">Front desk · collection</span>
      <StatusPill status={s as never} />
      {!sent ? (
        <Button size="lg" block disabled={pending} onClick={() => act(() => A.sendCollectionCode(p.jobId), () => setSent(true), "success")}>Send collection code</Button>
      ) : (
        <>
          <p className="body-sm">Ask the client to read the 6-digit code from WhatsApp.</p>
          <OtpInput value={code} onChange={(v) => { setCode(v); if (v.length === 6 && !pending) act(() => A.collect(p.jobId, v), handedOver, "done"); }} autoFocus />
          <Button size="lg" block variant="success" disabled={pending || code.length < 6} onClick={() => act(() => A.collect(p.jobId, code), handedOver, "done")}>Hand over and close</Button>
          {code.length < 6 && <Need>Enter the 6-digit code from the client.</Need>}
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => act(() => A.sendCollectionCode(p.jobId), undefined, "success")}>Send a new code</Button>
        </>
      )}
      <ManagerRelease jobId={p.jobId} onDone={handedOver} />
      <Err e={error} />
    </Card>
  );
}

/** Small link at the desk: release without the client's code, approved on the spot with the store manager's PIN. */
function ManagerRelease({ jobId, onDone }: { jobId: string; onDone: () => void }) {
  const { act, pending, error } = useAct();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pin, setPin] = useState("");
  const close = () => { setOpen(false); setPin(""); };
  return (
    <>
      <button type="button" className="link-quiet body-sm" onClick={() => setOpen(true)}>Release without code</button>
      {open && (
        <div className="dialog-backdrop" role="dialog" aria-modal="true" aria-labelledby="rel-title" onClick={close}>
          <div className="dialog" style={{ alignItems: "stretch", textAlign: "start" }} onClick={(e) => e.stopPropagation()}>
            <div id="rel-title" className="h3">Release without code</div>
            <p className="body-sm muted">The store manager approves this with their PIN.</p>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason, e.g. client lost their phone, ID checked" autoFocus />
            <Field label="Store manager PIN">
              <input className="pin pin-wide" type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
            </Field>
            {!reason.trim() ? <Need>Write why it&apos;s released without the code.</Need> : pin.length < 4 && <Need>The store manager types their PIN.</Need>}
            <Err e={error} />
            <div className="grid w-full gap-2">
              <Button size="lg" block variant="success" disabled={pending || !reason.trim() || pin.length < 4} onClick={() => act(() => A.releaseWithManagerPin(jobId, reason, pin), () => { close(); onDone(); }, "done")}>Approve and release</Button>
              <Button size="lg" block variant="secondary" onClick={close}>Cancel</Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Store manager: hand an item back when the client can't show the code. */
function ReleaseForm({ jobId }: { jobId: string }) {
  const { act, pending, error } = useAct();
  const [override, setOverride] = useState("");
  return (
    <details>
      <summary className="body-sm subtle">Release without the code</summary>
      <div className="mt-2 flex flex-col gap-2">
        <Input value={override} onChange={(e) => setOverride(e.target.value)} placeholder="Reason, e.g. client lost their phone, ID checked" />
        <Button variant="secondary" block disabled={pending || !override.trim()} onClick={() => act(() => A.releaseWithoutCode(jobId, override), undefined, "done")}>Release</Button>
        {!override.trim() && <Need>Write why it&apos;s released without the code.</Need>}
        <Err e={error} />
      </div>
    </details>
  );
}

function ReleaseBlock(p: PanelData) {
  return (
    <Card className="flex flex-col gap-3">
      <span className="eyebrow">Collection</span>
      <p className="body-sm muted">The front desk hands it over with the client&apos;s code.</p>
      <ReleaseForm jobId={p.jobId} />
    </Card>
  );
}

/** The parts the technician fits on this repair (approved by the client, or the warranty parts list). */
function PartsToFit({ parts }: { parts: PanelData["repairParts"] }) {
  const ps = parts.filter((x) => x.kind === "part");
  if (!ps.length) return <p className="body-sm subtle">No parts listed for this repair.</p>;
  return (
    <div className="inset flex flex-col gap-1">
      <span className="body-sm font-semibold">Parts for this repair</span>
      {ps.map((x, i) => <div key={i} className="flex justify-between gap-2 body-sm"><span>{x.description}</span><span className="num muted">× {x.qty}</span></div>)}
    </div>
  );
}

function Questions(p: PanelData) {
  const { act, pending, error } = useAct();
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [back, setBack] = useState<Record<string, string>>({});
  return (
    <Card className="flex flex-col gap-3" style={{ borderColor: "#e9b6b2" }}>
      <span className="eyebrow" style={{ color: "var(--danger)" }}>Technician asks</span>
      {p.escalations.map((e) => e.reason === "not_repairable" ? (
        <div key={e.id} className="flex flex-col gap-2">
          <h3 className="h3">Not repairable?</h3>
          <div className="inset body-sm"><b>Technician:</b> {e.note}</div>
          <Input value={answers[e.id] ?? e.note ?? ""} onChange={(ev) => setAnswers({ ...answers, [e.id]: ev.target.value })} placeholder="Reason the client sees" />
          <span className="body-sm subtle">Approving tells the client this reason. The item goes back at no charge.</span>
          <Button variant="danger" block disabled={pending} onClick={() => act(() => A.approveNotRepairable(e.id, answers[e.id] ?? e.note ?? ""), () => router.push("/staff/supervisor"), "done")}>Approve · not repairable</Button>
          <details className="inset">
            <summary className="body-sm font-semibold">No, it can be repaired</summary>
            <div className="mt-2 flex flex-col gap-2">
              <Input value={back[e.id] ?? ""} onChange={(ev) => setBack({ ...back, [e.id]: ev.target.value })} placeholder="Tell the technician what to do" />
              <Button variant="secondary" block disabled={pending || !back[e.id]?.trim()} onClick={() => act(() => A.resolveEscalation(e.id, `Not approved: ${back[e.id]}`), () => router.push("/staff/supervisor"), "success")}>Send back to the technician</Button>
              {!back[e.id]?.trim() && <Need>Write what the technician should do.</Need>}
            </div>
          </details>
        </div>
      ) : (
        <div key={e.id} className="flex flex-col gap-2">
          <div className="inset body-sm">{e.note}</div>
          <Input value={answers[e.id] ?? ""} onChange={(ev) => setAnswers({ ...answers, [e.id]: ev.target.value })} placeholder="Your answer" />
          <Button variant="secondary" block disabled={pending || !answers[e.id]} onClick={() => act(() => A.resolveEscalation(e.id, answers[e.id]), undefined, "success")}>Send answer</Button>
          {!answers[e.id] && <Need>Write your answer.</Need>}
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
    <Card className="flex flex-col gap-2">
      <Field label="Note for the team" hint="Staff only. The client never sees notes.">
        <textarea className="textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Client asked to keep the old wheel" />
      </Field>
      <Button variant="secondary" block disabled={pending || !note.trim()} onClick={() => act(() => A.addNote(jobId, note), () => setNote(""), "success")}>Save note</Button>
      <Err e={error} />
    </Card>
  );
}
