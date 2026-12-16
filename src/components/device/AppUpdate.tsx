"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type Updater = {
  install(o: { url: string }): Promise<{ status: "installing" | "permission" }>;
  addListener(e: "progress", cb: (p: { percent: number }) => void): Promise<{ remove(): void }> | { remove(): void };
};
const updater = () =>
  (globalThis as { Capacitor?: { Plugins?: Record<string, unknown> } }).Capacitor?.Plugins?.AppUpdater as Updater | undefined;

/** "JashanmalApp/phone JashanmalBuild/42" → { kind: "phone", build: 42 }. Builds before the updater have no number (0). */
function installed() {
  const ua = navigator.userAgent;
  const kind = /JashanmalApp\/(phone|tablet)/.exec(ua)?.[1] as "phone" | "tablet" | undefined;
  return kind ? { kind, build: Number(/JashanmalBuild\/(\d+)/.exec(ua)?.[1] ?? 0) } : null;
}

// Client-facing screens on a tablet never show it (a client could tap it); staff update from the
// staff screens or the tablet setup screen (hold the logo for 3 seconds).
const HIDDEN = ["/kiosk", "/display", "/walkin", "/book", "/q/", "/t/", "/quote/", "/pay/", "/feedback/", "/verify"];
const EVERY = 30 * 60_000;

/**
 * Inside the Android apps: checks the site for a newer app build on launch and every 30 minutes,
 * then offers "Update" (downloads in the app and opens Android's installer: one more tap on "Install").
 */
export function AppUpdate() {
  const path = usePathname();
  const [latest, setLatest] = useState(0);
  const [mine, setMine] = useState<ReturnType<typeof installed>>(null);
  const [state, setState] = useState<"idle" | "busy" | "allow" | "error">("idle");
  const [pct, setPct] = useState<number | null>(null);
  const [later, setLater] = useState(false);

  useEffect(() => {
    const me = installed();
    if (!me) return;
    const check = () => fetch("/download/version", { cache: "no-store" }).then((r) => r.json() as Promise<{ build: number }>).then((v) => { setMine(me); setLatest(v.build); }).catch(() => {});
    void check();
    const t = setInterval(check, EVERY);
    return () => clearInterval(t);
  }, []);

  if (!mine || !latest || latest <= mine.build || later || HIDDEN.some((h) => path.startsWith(h))) return null;
  const url = `${location.origin}/download/${mine.kind === "tablet" ? "tablet" : "staff"}-app.apk`;
  const plugin = updater();

  const go = async () => {
    if (!plugin) return;
    setState("busy");
    setPct(null);
    // Progress is a bonus: never wait on the listener before starting the download (older app builds
    // send no progress when the size is unknown). A watchdog ends a download that never finishes.
    let sub: { remove(): void } | null = null;
    try {
      void Promise.resolve(plugin.addListener("progress", (p) => setPct(p.percent))).then((s) => { sub = s; }, () => {});
    } catch { /* no progress events */ }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const r = await Promise.race([
        plugin.install({ url }),
        new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error("timeout")), 4 * 60_000); }),
      ]);
      setState(r.status === "permission" ? "allow" : "idle");
    } catch {
      setState("error");
    } finally {
      clearTimeout(timer);
      (sub as { remove(): void } | null)?.remove();
      setPct(null);
    }
  };

  return (
    <div className="app-update" role="status">
      <div className="min-w-0">
        <div className="font-semibold">New app version</div>
        <div className="body-sm" style={{ opacity: 0.85 }}>
          {!plugin ? <>Last manual update: open <b>{location.host}/download</b> in Chrome and install it. Future updates are one tap.</>
            : state === "busy" ? (pct ? `Downloading… ${pct}%` : "Downloading… the installer opens in a moment.")
            : state === "allow" ? "Turn on “Allow from this source”, go back, then tap Update again."
            : state === "error" ? "Download failed. Check the Wi-Fi and try again."
            : "Tap Update, then Install. Takes about a minute."}
        </div>
      </div>
      {plugin && <button type="button" className="btn btn-sm" disabled={state === "busy"} onClick={go}>{state === "busy" ? "…" : "Update"}</button>}
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLater(true)}>Later</button>
    </div>
  );
}
