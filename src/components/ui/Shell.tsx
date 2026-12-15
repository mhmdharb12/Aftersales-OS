import type { ReactNode } from "react";
import Link from "next/link";

/** Official Jashanmal lock-ups (from the brand's NEW LOGO artwork). Never recolour, crop or add effects. */
const LOGOS = {
  horizontal: { src: "/brand/jashanmal-horizontal.png", ratio: 1598 / 120 },
  "horizontal-white": { src: "/brand/jashanmal-horizontal-white.png", ratio: 1598 / 120 },
  mark: { src: "/brand/jashanmal-mark.png", ratio: 1 },
  stacked: { src: "/brand/jashanmal-stacked.png", ratio: 720 / 849 },
} as const;
export type LogoVariant = keyof typeof LOGOS;

/**
 * Tenant logo. White-label: swap the files in /public/brand.
 * horizontal = wide headers, mark = the "J" circle where space is tight, stacked = hero spots.
 */
export function Wordmark({ variant = "horizontal", height = 18, sub }: { variant?: LogoVariant; height?: number; sub?: string }) {
  const l = LOGOS[variant];
  return (
    <span className="inline-flex flex-col gap-1.5" style={variant === "stacked" ? { alignItems: "center" } : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static brand asset, fixed size */}
      <img className="logo" src={l.src} alt="Jashanmal" height={height} width={Math.round(height * l.ratio)} style={{ height, ...(variant === "stacked" ? { alignSelf: "center", objectPosition: "center" } : null) }} />
      {sub && <span className="wordmark-sub">{sub}</span>}
    </span>
  );
}

export type NavItem = { href: string; label: ReactNode; badge?: number; current?: boolean };

/** Tablet staff chrome: wordmark, role chip, role tabs, right slot. */
export function StaffAppBar({ role, nav = [], right }: { role: ReactNode; nav?: NavItem[]; right?: ReactNode }) {
  return (
    <header className="appbar">
      <Wordmark variant="mark" height={32} />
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
      <Wordmark height={16} />
      {end ?? (start ? <span className="w-11" /> : null)}
    </header>
  );
}

/** Bottom action area pinned on phones: one primary action. */
export function StickyFooter({ children }: { children: ReactNode }) {
  return <footer className="sticky bottom-0 flex flex-col gap-2 border-t border-line bg-surface px-5 pb-6 pt-3.5">{children}</footer>;
}
