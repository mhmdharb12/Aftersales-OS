"use client";
import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui";
import { staffLogin } from "./actions";

type U = { id: string; name: string; roleLabel: string };

/** Staff PINs are 4 digits in the demo; the form signs in as soon as the last digit is typed. */
const PIN_LENGTH = 4;

/** Demo login: tap who you are, enter the PIN. Fast for role-play on shared tablets. */
export function LoginForm({ users }: { users: U[] }) {
  const [state, action, pending] = useActionState(staffLogin, {});
  const formRef = useRef<HTMLFormElement>(null);
  const pinRef = useRef<HTMLInputElement>(null);
  // Wrong PIN: clear the box and put the cursor back so they can retype at once.
  useEffect(() => {
    if (state?.error && pinRef.current) { pinRef.current.value = ""; pinRef.current.focus(); }
  }, [state]);
  return (
    <form ref={formRef} action={action} className="flex flex-1 flex-col gap-5">
      <fieldset className="flex flex-col gap-3">
        <legend className="h2 mb-3">Who&apos;s working?</legend>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
          {users.map((u, i) => (
            <label key={u.id} data-user={u.id} className="choice relative cursor-pointer flex-col" style={{ gap: 2, minHeight: 60, alignItems: "flex-start", justifyContent: "center" }}>
              <input type="radio" name="userId" value={u.id} required defaultChecked={i === 0} />
              <span className="font-semibold">{u.roleLabel}</span>
              <span className="body-sm muted">{u.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-auto flex flex-col gap-3 md:mt-0 md:flex-row md:items-end">
        <div className="flex w-full flex-col gap-2 md:w-auto">
          <label htmlFor="pin" className="label">Staff PIN</label>
          <input
            id="pin" name="pin" type="password" inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={PIN_LENGTH} required
            ref={pinRef} className="pin pin-wide num"
            onChange={(e) => {
              e.currentTarget.value = e.currentTarget.value.replace(/\D/g, "");
              if (e.currentTarget.value.length === PIN_LENGTH && !pending) formRef.current?.requestSubmit();
            }}
          />
        </div>
        <Button size="lg" block disabled={pending} className="md:max-w-[280px]" style={{ height: 60 }}>{pending ? "Signing in…" : "Sign in"}</Button>
      </div>
      {state?.error && <p className="body-sm" style={{ color: "var(--danger)" }}>{state.error}</p>}
      <p className="body-sm subtle">Demo: one person per role. Full system: single sign-on and role permissions.</p>
    </form>
  );
}
