"use client";
import { useActionState } from "react";
import { confirmCode, requestCode } from "./actions";

type State = { step: "phone" | "code"; phone?: string; error?: string };

export function VerifyForm({ next, prefill }: { next: string; prefill?: string }) {
  const [state, setState] = useActionState(
    async (prev: State, form: FormData) => (prev.step === "phone" ? requestCode(prev, form) : confirmCode(prev, form)),
    { step: "phone" } as State,
  );
  return (
    <form action={setState} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      {state.step === "phone" ? (
        <label className="block text-sm font-medium">
          Mobile number
          <input name="phone" type="tel" inputMode="tel" defaultValue={prefill} required placeholder="050 123 4567"
            className="mt-1 w-full rounded-lg border border-border p-3" />
        </label>
      ) : (
        <label className="block text-sm font-medium">
          Code sent to {state.phone} on WhatsApp
          <input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus
            onChange={(e) => { if (e.target.value.replace(/\D/g, "").length === 6) e.target.form?.requestSubmit(); }}
            className="mt-1 w-full rounded-lg border border-border p-3 text-center text-2xl tracking-[0.5em]" />
        </label>
      )}
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      <button className="w-full rounded-lg bg-primary p-3 font-medium text-primary-contrast">
        {state.step === "phone" ? "Send code on WhatsApp" : "Verify"}
      </button>
    </form>
  );
}
