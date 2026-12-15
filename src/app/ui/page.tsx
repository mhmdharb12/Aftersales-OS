import { CLIENT_GROUPS } from "@/lib/domain/statuses";
import {
  Button, Card, CardHeader, Eyebrow, GroupProgress, PhoneInput, ScanPrompt, SlaTimer, Stat, StatusPill, Timeline, TokenBadge, ChatBubble, WaMessage, Wordmark,
} from "@/components/ui";

export const metadata = { title: "UI kit" };

const now = Date.now();
const iso = (minFromNow: number) => new Date(now + minFromNow * 60_000).toISOString();

/** Living reference for the design system. Canvas with full screens: docs/design.md. */
export default function UiKitPage() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 p-6">
      <div className="flex items-end justify-between border-b border-line pb-6">
        <Wordmark sub="Aftersales OS · UI kit" height={24} />
        <a className="body-sm" href="https://claude.ai/artifact/CYs2qasr3uR44KxYfF47vY">Open the design canvas</a>
      </div>

      <Card className="flex flex-col gap-3">
        <Eyebrow>Status groups</Eyebrow>
        <div className="flex flex-wrap gap-2">
          {CLIENT_GROUPS.map((g) => <StatusPill key={g.code} group={g.code} />)}
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusPill status="quote_sent" />
          <StatusPill status="awaiting_parts" />
          <StatusPill status="qa_failed" />
          <StatusPill tone="success">Paid 120 AED</StatusPill>
          <StatusPill tone="danger" dot={false}>Low score</StatusPill>
        </div>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <Eyebrow>Buttons</Eyebrow>
          <div className="flex flex-wrap gap-2">
            <Button>Approve quote</Button>
            <Button variant="secondary">Add photo</Button>
            <Button variant="ghost">Cancel</Button>
            <Button variant="success">Pass QA</Button>
            <Button variant="danger">Reject claim</Button>
            <Button variant="accent">Call next</Button>
          </div>
          <Button size="lg" block>Staff large</Button>
        </Card>
        <Card className="flex flex-col gap-3">
          <Eyebrow>Tokens and SLA</Eyebrow>
          <div className="flex items-center gap-3"><TokenBadge token="TS001" /><TokenBadge token="WI001" /></div>
          <div className="flex flex-wrap gap-2">
            <SlaTimer startedAt={iso(-60)} dueAt={iso(600)} />
            <SlaTimer startedAt={iso(-300)} dueAt={iso(45)} />
            <SlaTimer startedAt={iso(-300)} dueAt={iso(-120)} />
          </div>
          <PhoneInput defaultValue="50 123 4321" aria-label="Mobile number" />
        </Card>
        <Card className="flex flex-col gap-4">
          <Eyebrow>Progress and timeline</Eyebrow>
          <GroupProgress current="approval_payment" />
          <Timeline items={[
            { id: "a", title: "Quote sent for your approval", time: "Today 12:20", state: "now" },
            { id: "b", title: "Warranty not approved by Delsey", detail: "Impact damage, not a manufacturing defect", time: "Today 12:05", state: "done" },
          ]} />
        </Card>
        <ScanPrompt title="Hold phone to a tag" hint="The job opens by itself. No typing." />
        <Card flush>
          <CardHeader title="Shared inbox" />
          <div className="flex flex-col gap-2 p-4">
            <ChatBubble kind="in" meta="12:26">Can I fix only the wheel?</ChatBubble>
            <ChatBubble kind="note">Internal note: wheel-only is fine.</ChatBubble>
            <ChatBubble kind="out" meta="12:31 ✓✓">Yes of course, untick the handle line and sign. – Rania</ChatBubble>
          </div>
        </Card>
        <div className="wa flex flex-col gap-2 rounded-lg p-3">
          <WaMessage time="10:58" code="M04">We&apos;ve received your Delsey cabin trolley. Job number JOB-1042.</WaMessage>
          <WaMessage time="12:26" out>Can I fix only the wheel?</WaMessage>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Jobs today" value="23" sub="14 walk-in · 9 slot" />
        <Stat label="SLA breaches" value="2" tone="danger" />
        <Stat label="Avg rating" value="4.7" />
        <Stat label="Paid today" value="1,840" sub="AED" />
      </div>
    </div>
  );
}
