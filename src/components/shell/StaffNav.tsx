"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Wordmark } from "@/components/ui/Shell";
import { fmtWhen } from "@/lib/time";
import { alertLabel, alertTone } from "@/lib/domain/alerts";
import { markAlertRead, markAlertsRead } from "./actions";
import { CueOnIncrease, SoundToggle } from "@/components/feedback/Cues";

export type Section = { href: string; label: string; icon: IconName };
export type Alert = { id: string; title: string; body: string | null; jobId: string | null; kind: string; at: string };


function Bell({ count, onClick, open }: { count: number; onClick: () => void; open: boolean }) {
  return (
    <button type="button" className={`icon-btn bell-btn${count > 0 ? " has-count" : ""}`} aria-current={open ? "page" : undefined} onClick={onClick} title="Alerts" aria-label={`Alerts, ${count} unread`}>
      <Icon name="bell" />
      {count > 0 && <span className="bell-count">{count > 99 ? "99+" : count}</span>}
    </button>
  );
}

/** Client WhatsApp conversations waiting for a reply: opens the shared inbox. */
function Messages({ count, on }: { count: number; on: boolean }) {
  return (
    <Link href="/staff/inbox" className={`icon-btn bell-btn msgs${count > 0 ? " has-count" : ""}`} aria-current={on ? "page" : undefined} title="Client messages" aria-label={`Client messages, ${count} waiting`}>
      <Icon name="chat" />
      {count > 0 && <span className="bell-count">{count > 99 ? "99+" : count}</span>}
    </Link>
  );
}

const noop = () => () => {};
/** True inside the kiosk tablet app (its user agent ends with JashanmalApp/tablet). */
export const useTabletApp = () => useSyncExternalStore(noop, () => navigator.userAgent.includes("JashanmalApp/tablet"), () => false);

export function StaffNav({ sections, home, roleLabel, name, canTap, alerts, messages, children }: {
  sections: Section[]; home: string; roleLabel: string; name: string; canTap: boolean; alerts: Alert[]; messages: number | null; children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const [sheet, setSheet] = useState(false);
  const [bell, setBell] = useState(false);
  const tabletApp = useTabletApp();
  // Phone: the floating menu slides away while scrolling down so it never sits on a button, and comes back on scroll up or at the end.
  const [hiddenOn, setHiddenOn] = useState<string | null>(null);
  const hideFab = hiddenOn === path;
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 8;
      if (Math.abs(y - last) < 6) return;
      setHiddenOn(y > last && y > 80 && !atEnd ? path : null);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [path]);
  // A job or the tap screen belongs to the person's own area, so that tab stays lit there.
  const active = sections.find((s) => path === s.href || path.startsWith(`${s.href}/`))?.href ?? (path.startsWith("/staff/jobs") ? home : null);
  const onTap = path === "/staff/tap";
  const isRoot = sections.some((s) => s.href === path) || onTap || path === "/staff/inbox";
  const initials = name.replace(/\(.*\)/, "").trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  const cur = (on: boolean) => (on ? ("page" as const) : undefined);

  // Phone menu: up to 3 areas + Tap + Me. More areas go in the Me sheet.
  const phoneTabs = sections.length > 3 ? sections.slice(0, 3) : sections;
  const extra = sections.length > 3 ? sections.slice(3) : [];

  return (
    <div className="with-fab flex min-h-dvh flex-col bg-canvas">
      {/* New alert or client message while on any staff screen: sound, and a vibration on phones. */}
      <CueOnIncrease count={alerts.length} kind="alert" />
      {messages !== null && <CueOnIncrease count={messages} kind="message" />}
      <header className="topbar">
        {/* Tablet and desktop */}
        <div className="hidden md:block">
          <div className="appbar">
            <Link href={home} style={{ textDecoration: "none" }} aria-label="Home"><Wordmark variant="mark" height={32} /></Link>
            {sections.length > 1 && <span className="hidden xl:contents"><span className="role-chip">{roleLabel}</span></span>}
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
            {messages !== null && <Messages count={messages} on={path.startsWith("/staff/inbox")} />}
            <Bell count={alerts.length} open={bell} onClick={() => setBell(true)} />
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
            <span className="flex min-w-0 items-center gap-2">
              <span className="role-chip truncate" style={{ height: 28, fontSize: 12 }}>{roleLabel}</span>
              {messages !== null && <Messages count={messages} on={path.startsWith("/staff/inbox")} />}
              <Bell count={alerts.length} open={bell} onClick={() => setBell(true)} />
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col px-4 py-4 md:px-6 md:py-5">{children}</main>
      <div className="fab-space md:hidden" />

      <div className="md:hidden">
        <nav className={`fab-nav${hideFab ? " fab-hidden" : ""}`} aria-label="Menu">
          {phoneTabs.map((s) => (
            <Link key={s.href} href={s.href} aria-current={cur(active === s.href)}><Icon name={s.icon} /><span>{s.label}</span></Link>
          ))}
          {canTap && <Link href="/staff/tap" className="fab-tap" aria-current={cur(onTap)}><Icon name="tap" /><span>Tap tag</span></Link>}
          <button type="button" onClick={() => setSheet(true)} aria-current={cur(!!extra.find((s) => s.href === active))}>
            <Icon name={extra.length ? "more" : "user"} /><span>{extra.length ? "More" : "Me"}</span>
          </button>
        </nav>
      </div>

      {bell && (
        <div className="sheet-backdrop" onClick={() => setBell(false)}>
          <div className="sheet sheet-pop alerts-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="h3">Alerts{alerts.length ? ` (${alerts.length})` : ""}</h2>
              {alerts.length > 0 && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { void markAlertsRead(); setBell(false); }}>Mark all read</button>
              )}
            </div>
            {alerts.length === 0 && <p className="body-sm muted" style={{ padding: "12px 0" }}>Nothing new. Questions, answers and overdue jobs show up here.</p>}
            <div className="alerts-list">
              {alerts.map((n) => (
                <Link key={n.id} href={n.jobId ? `/staff/jobs/${n.jobId}` : home} className="alert-item"
                  onClick={() => { void markAlertRead(n.id); setBell(false); }}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="pill pill-plain" data-tone={alertTone(n.kind)} style={{ height: 22 }}>{alertLabel(n.kind)}</span>
                    <span className="tl-time">{fmtWhen(new Date(n.at))}</span>
                  </span>
                  <span className="body-sm font-semibold">{n.title}</span>
                  {n.body && <span className="body-sm subtle">{n.body}</span>}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {sheet && (
        <div className="sheet-backdrop" onClick={() => setSheet(false)}>
          <div className="sheet sheet-pop" onClick={(e) => e.stopPropagation()}>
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
            <SoundToggle className="row" />
            <form action="/staff/logout" method="post">
              <button className="row" style={{ color: "var(--danger)" }}><Icon name="logout" /><span className="row-main">Sign out</span></button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
