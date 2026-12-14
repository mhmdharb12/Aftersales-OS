import Link from "next/link";
import { STAFF_ROLES, ROLE_ACCESS } from "@/lib/domain/roles";
import type { StaffSession } from "@/lib/auth/session";

/** Thin placeholder; the UI/UX work replaces the visuals. Keep the props. */
export function StaffShell({ staff, children }: { staff: StaffSession; children: React.ReactNode }) {
  const nav = STAFF_ROLES.filter((r) => r.code !== "admin" && ROLE_ACCESS[r.home]?.includes(staff.role));
  const unique = [...new Map(nav.map((r) => [r.home, r])).values()];
  return (
    <div className="min-h-dvh">
      <header className="flex items-center gap-4 border-b border-border bg-primary px-4 py-3 text-primary-contrast">
        <span className="font-semibold">Jashanmal Service</span>
        <nav className="flex gap-3 text-sm opacity-90">
          {unique.map((r) => (
            <Link key={r.home} href={r.home} className="hover:underline">
              {r.label}
            </Link>
          ))}
        </nav>
        <span className="ms-auto text-sm opacity-90">
          {staff.name} · {STAFF_ROLES.find((r) => r.code === staff.role)?.label}
        </span>
        <form action="/staff/logout" method="post">
          <button className="text-sm underline">Sign out</button>
        </form>
      </header>
      <main className="mx-auto max-w-6xl p-4">{children}</main>
    </div>
  );
}
