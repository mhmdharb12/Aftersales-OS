import type { ReactNode } from "react";
import Link from "next/link";

/** Tenant wordmark. White-label: swap the text or render the tenant logo here. */
export function Wordmark({ name = "Jashanmal", sub, size = 15 }: { name?: string; sub?: string; size?: number }) {
  return (
    <span className="inline-flex flex-col gap-1">
      <span className="wordmark" style={{ fontSize: size }}>{name}</span>
      {sub && <span className="wordmark-sub">{sub}</span>}
    </span>
  );
}

export type NavItem = { href: string; label: ReactNode; badge?: number; current?: boolean };

/** Tablet staff chrome: wordmark, role chip, role tabs, right slot. */
export function StaffAppBar({ role, nav = [], right }: { role: ReactNode; nav?: NavItem[]; right?: ReactNode }) {
  return (
    <header className="appbar">
      <Wordmark />
      <span className="role-chip">{role}</span>
      {nav.length > 0 && (
        <nav className="seg" aria-label="Sections">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} aria-current={n.current ? "true" : undefined}>
              {n.label}
              {!!n.badge && <span className="badge ms-1.5">{n.badge}</span>}
            </Link>
          ))}
        </nav>
      )}
      <span className="spacer" />
      {right}
    </header>
  );
}

/** Phone top bar (client pages and technician app). */
export function PhoneTopBar({ start, end, center = true }: { start?: ReactNode; end?: ReactNode; center?: boolean }) {
  return (
    // Inline style: components.css is unlayered, so it beats Tailwind's layered utilities.
    <header className="phone-top" style={center && !start && !end ? { justifyContent: "center" } : undefined}>
      {start}
      <Wordmark />
      {end ?? (start ? <span className="w-11" /> : null)}
    </header>
  );
}

/** Bottom action area pinned on phones: one primary action. */
export function StickyFooter({ children }: { children: ReactNode }) {
  return <footer className="sticky bottom-0 flex flex-col gap-2 border-t border-line bg-surface px-5 pb-6 pt-3.5">{children}</footer>;
}
