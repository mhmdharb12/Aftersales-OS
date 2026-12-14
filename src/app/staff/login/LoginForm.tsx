"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui";
import { staffLogin } from "./actions";

type U = { id: string; name: string; roleLabel: string };

/** Demo login: tap who you are, enter the PIN. Fast for role-play on shared tablets. */
export function LoginForm({ users }: { users: U[] }) {
  const [state, action, pending] = useActionState(staffLogin, {});
  return (
    <form action={action} className="flex flex-1 flex-col gap-5">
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
        <div className="flex flex-col gap-2">
          <label htmlFor="pin" className="label">Staff PIN</label>
          <input id="pin" name="pin" type="password" inputMode="numeric" autoComplete="off" maxLength={8} required className="pin num" />
        </div>
        <Button size="lg" block disabled={pending} className="md:max-w-[280px]" style={{ height: 60 }}>{pending ? "Signing in…" : "Sign in"}</Button>
      </div>
      {state?.error && <p className="body-sm" style={{ color: "var(--danger)" }}>{state.error}</p>}
      <p className="body-sm subtle">Demo: one person per role. Full system: single sign-on and role permissions.</p>
    </form>
  );
}
