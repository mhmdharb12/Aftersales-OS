"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Wordmark } from "@/components/ui/Shell";

const KEY = "aos.device.screen";
const SCREENS: { href: string; title: string; text: string; icon: IconName }[] = [
  { href: "/staff/login", title: "Front desk (staff)", text: "Advisor queue, check-in with the USB tag reader, collection.", icon: "desk" },
  { href: "/kiosk", title: "Client kiosk", text: "At the entrance: clients take a token or check in for their booking.", icon: "qr" },
  { href: "/display/queue", title: "Queue display", text: "Now serving and who is next. Updates by itself.", icon: "list" },
  { href: "/staff/login?for=workshop", title: "Workshop (staff)", text: "Technicians and the line manager: tap tags, jobs, board.", icon: "wrench" },
];

const noop = () => () => {};

/** Remembers the chosen screen on this tablet and opens it on every start. ?change=1 shows the choice again. */
export function DeviceSetup() {
  const saved = useSyncExternalStore(noop, () => localStorage.getItem(KEY), () => null);
  const change = useSyncExternalStore(noop, () => new URLSearchParams(location.search).has("change"), () => true);
  const [going, setGoing] = useState(false);
  useEffect(() => {
    if (saved && !change) location.replace(saved);
  }, [saved, change]);
  const pick = (href: string) => { localStorage.setItem(KEY, href); setGoing(true); location.replace(href); };

  if ((saved && !change) || going) return <main className="grid min-h-dvh place-items-center"><Wordmark variant="stacked" height={140} /></main>;
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-5 px-5 py-6" style={{ paddingTop: "calc(24px + var(--sa-top))" }}>
      <Wordmark sub="Set up this tablet" height={18} />
      <div>
        <h1 className="h2">What should this tablet show?</h1>
        <p className="body-sm muted mt-1">It opens this screen every time it starts. To change it later, hold the Jashanmal logo for 3 seconds (staff screens: tap your initials, then &quot;Switch this tablet&apos;s screen&quot;).</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {SCREENS.map((s) => (
          <button key={s.href} type="button" onClick={() => pick(s.href)} className="choice text-start" style={{ alignItems: "flex-start", minHeight: 96, cursor: "pointer", boxShadow: saved === s.href ? "inset 0 0 0 1px var(--ink)" : undefined, borderColor: saved === s.href ? "var(--ink)" : undefined }}>
            <span className="icon-btn" style={{ background: "var(--canvas)", border: 0 }}><Icon name={s.icon} /></span>
            <span className="flex flex-col gap-1">
              <span className="font-semibold">{s.title}{saved === s.href ? " · current" : ""}</span>
              <span className="body-sm muted">{s.text}</span>
            </span>
          </button>
        ))}
      </div>
    </main>
  );
}
