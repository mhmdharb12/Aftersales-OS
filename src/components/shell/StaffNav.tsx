"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Wordmark } from "@/components/ui/Shell";

export type Section = { href: string; label: string; icon: IconName };

const noop = () => () => {};
/** True inside the kiosk tablet app (its user agent ends with JashanmalApp/tablet). */
export const useTabletApp = () => useSyncExternalStore(noop, () => navigator.userAgent.includes("JashanmalApp/tablet"), () => false);

export function StaffNav({ sections, home, roleLabel, name, canTap, children }: {
  sections: Section[]; home: string; roleLabel: string; name: string; canTap: boolean; children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const [sheet, setSheet] = useState(false);
  const tabletApp = useTabletApp();
  // A job or the tap screen belongs to the person's own area, so that tab stays lit there.
  const active = sections.find((s) => path === s.href || path.startsWith(`${s.href}/`))?.href ?? (path.startsWith("/staff/jobs") ? home : null);
  const onTap = path === "/staff/tap";
  const isRoot = sections.some((s) => s.href === path) || onTap;
  const initials = name.replace(/\(.*\)/, "").trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  const cur = (on: boolean) => (on ? ("page" as const) : undefined);

  // Phone menu: up to 3 areas + Tap + Me. More areas go in the Me sheet.
  const phoneTabs = sections.length > 3 ? sections.slice(0, 3) : sections;
  const extra = sections.length > 3 ? sections.slice(3) : [];

  return (
    <div className="with-fab flex min-h-dvh flex-col bg-canvas">
      <header className="topbar">
        {/* Tablet and desktop */}
        <div className="hidden md:block">
          <div className="appbar">
            <Link href={home} style={{ textDecoration: "none" }} aria-label="Home"><Wordmark variant="mark" height={32} /></Link>
            <span className="hidden xl:contents"><span className="role-chip">{roleLabel}</span></span>
            {sections.length > 1 && (
              <nav className="seg" aria-label="Areas">
                {sections.map((s) => (
                  <Link key={s.href} href={s.href} aria-current={active === s.href ? "true" : undefined}>
                    <Icon name={s.icon} />{s.label}
                  </Link>
                ))}
              </nav>
            )}
            {sections.length === 1 && <span className="role-chip">{roleLabel}</span>}
            <span className="spacer" />
            {canTap && (
              <Link href="/staff/tap" className="icon-btn" aria-current={cur(onTap)} title="Tap a tag" aria-label="Tap a tag"><Icon name="tap" /></Link>
            )}
            <button type="button" className="avatar" style={{ border: 0, cursor: "pointer" }} onClick={() => setSheet(true)} title={name} aria-label="Account">{initials}</button>
          </div>
        </div>
        {/* Phone */}
        <div className="md:hidden">
          <div className="phone-top">
            {isRoot ? <Wordmark variant="mark" height={28} /> : (
              <button type="button" className="icon-btn" style={{ border: 0 }} onClick={() => router.back()} aria-label="Back"><Icon name="back" /></button>
            )}
            <span className="role-chip" style={{ height: 28, fontSize: 12 }}>{roleLabel}</span>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col px-4 py-4 md:px-6 md:py-5">{children}</main>
      <div className="fab-space md:hidden" />

      <div className="md:hidden">
        <nav className="fab-nav" aria-label="Menu">
          {phoneTabs.map((s) => (
            <Link key={s.href} href={s.href} aria-current={cur(active === s.href)}><Icon name={s.icon} /><span>{s.label}</span></Link>
          ))}
          {canTap && <Link href="/staff/tap" className="fab-tap" aria-current={cur(onTap)}><Icon name="tap" /><span>Tap tag</span></Link>}
          <button type="button" onClick={() => setSheet(true)} aria-current={cur(!!extra.find((s) => s.href === active))}>
            <Icon name={extra.length ? "more" : "user"} /><span>{extra.length ? "More" : "Me"}</span>
          </button>
        </nav>
      </div>

      {sheet && (
        <div className="sheet-backdrop md:items-start md:justify-end" onClick={() => setSheet(false)}>
          <div className="sheet md:mt-16 md:me-4 md:w-80 md:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="row" style={{ borderBottom: 0 }}>
              <span className="avatar">{initials}</span>
              <div className="row-main"><div className="font-semibold">{name}</div><div className="body-sm muted">{roleLabel}</div></div>
            </div>
            {extra.map((s) => (
              <Link key={s.href} href={s.href} className="row md:hidden" aria-current={cur(active === s.href)} onClick={() => setSheet(false)}>
                <Icon name={s.icon} /><span className="row-main">{s.label}</span>
              </Link>
            ))}
            {tabletApp && (
              <a href="/device?change=1" className="row"><Icon name="swap" /><span className="row-main">Switch this tablet&apos;s screen</span></a>
            )}
            <form action="/staff/logout" method="post">
              <button className="row" style={{ color: "var(--danger)" }}><Icon name="logout" /><span className="row-main">Sign out</span></button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
