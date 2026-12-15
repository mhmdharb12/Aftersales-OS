"use client";
import { useState } from "react";
import { Button, Segmented } from "@/components/ui";
import { useAct } from "@/components/staff/useAct";
import { note, reply } from "./actions";

export function Composer({ phone, jobId }: { phone: string; jobId: string | null }) {
  const { act, pending, error } = useAct();
  const [mode, setMode] = useState<"reply" | "note">("reply");
  const [text, setText] = useState("");
  return (
    <form className="flex flex-col gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); act(() => (mode === "reply" ? reply(phone, jobId, text) : note(jobId!, text)), () => setText(""), "success"); }}>
      {jobId && <Segmented value={mode} onChange={setMode} options={[{ value: "reply", label: "Reply on WhatsApp" }, { value: "note", label: "Internal note" }]} />}
      <div className="flex gap-2">
        <textarea className="textarea" rows={2} value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} placeholder={mode === "reply" ? "Type a reply. Ctrl + Enter sends." : "Only staff see this, e.g. the technician."} style={{ flex: 1 }} />
        <Button type="submit" disabled={pending || !text.trim()}>{mode === "reply" ? "Send" : "Save"}</Button>
      </div>
      {mode === "reply" && <p className="body-sm subtle">Your first reply in a chat starts with one line introducing you by first name.</p>}
      {error && <p className="body-sm" style={{ color: "var(--danger)" }}>{error}</p>}
    </form>
  );
}
