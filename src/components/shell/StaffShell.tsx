import Link from "next/link";
import { STAFF_ROLES, ROLE_ACCESS } from "@/lib/domain/roles";
import type { StaffSession } from "@/lib/auth/session";
import { Wordmark } from "@/components/ui/Shell";

/** Staff chrome for tablets and phones: wordmark, role chip, role tabs, user, sign out. */
export function StaffShell({ staff, children }: { staff: StaffSession; children: React.ReactNode }) {
  const nav = STAFF_ROLES.filter((r) => r.code !== "admin" && ROLE_ACCESS[r.home]?.includes(staff.role));
  const unique = [...new Map(nav.map((r) => [r.home, r])).values()];
  const roleLabel = STAFF_ROLES.find((r) => r.code === staff.role)?.label;
  const initials = staff.name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="appbar sticky top-0 z-10 flex-wrap gap-y-2 py-2" style={{ height: "auto", minHeight: 64 }}>
        <Wordmark />
        <span className="role-chip">{roleLabel}</span>
        {unique.length > 1 && (
          <nav className="seg" aria-label="Sections">
            {unique.map((r) => (
              <Link key={r.home} href={r.home}>
                {r.label}
              </Link>
            ))}
          </nav>
        )}
        <span className="spacer" />
        <Link href="/staff/tap" className="btn btn-secondary btn-sm">Tap a tag</Link>
        <span className="avatar" title={staff.name}>{initials}</span>
        <form action="/staff/logout" method="post">
          <button className="btn btn-ghost btn-sm">Sign out</button>
        </form>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6">{children}</main>
    </div>
  );
}
