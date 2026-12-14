"use client";
import { useActionState } from "react";
import { staffLogin } from "./actions";

type U = { id: string; name: string; roleLabel: string };

/** Demo login: pick yourself, enter PIN. Fast for role-play on shared tablets. */
export function LoginForm({ users }: { users: U[] }) {
  const [state, action, pending] = useActionState(staffLogin, {});
  return (
    <form action={action} className="space-y-4">
      <label className="block text-sm font-medium">
        Who are you?
        <select name="userId" required className="mt-1 w-full rounded-lg border border-border bg-surface p-3">
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} ({u.roleLabel})
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium">
        PIN
        <input name="pin" type="password" inputMode="numeric" autoComplete="off" required
          className="mt-1 w-full rounded-lg border border-border bg-surface p-3 tracking-widest" />
      </label>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      <button disabled={pending} className="w-full rounded-lg bg-primary p-3 font-medium text-primary-contrast disabled:opacity-60">
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
