"use client";
import { cue } from "@/lib/feedback/cue";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { sendFeedback } from "../../_lib/client-actions";

const TAGS = ["Speed", "Communication", "Quality", "Friendly staff"];

export function FeedbackForm({ token }: { token: string }) {
  const router = useRouter();
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-5">
      <div className="flex justify-center gap-2" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} stars`} onClick={() => setStars(n)}
            style={{ fontSize: 44, lineHeight: 1, background: "none", border: 0, color: n <= stars ? "#c9a227" : "#d8d4cc", cursor: "pointer" }}>★</button>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {TAGS.map((t) => (
          <button key={t} type="button" className={`slot px-3 ${tags.includes(t) ? "on" : ""}`} onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])}>{t}</button>
        ))}
      </div>
      <textarea className="textarea" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Anything else? (optional)" />
      {error && <p className="body-sm" style={{ color: "var(--danger)" }}>{error}</p>}
      <Button size="lg" block disabled={pending || !stars} onClick={() => start(async () => { const r = await sendFeedback(token, stars, tags, comment); if (r.ok) { cue("success"); router.push(r.next); } else { cue("error"); setError(r.error); } })}>Send</Button>
      {!stars && <p className="need-hint">Pick 1 to 5 stars.</p>}
    </div>
  );
}
