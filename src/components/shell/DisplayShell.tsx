import { Wordmark } from "@/components/ui/Shell";
import { HoldToExit } from "@/components/device/HoldToExit";

/** Full-screen frame. `tone="dark"` for the queue TV, `light` (default) for the kiosk. Hold the logo 3 s to leave. */
export function DisplayShell({ children, tone = "light" }: { children: React.ReactNode; tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  return (
    <div className={`${dark ? "bg-ink text-white" : "bg-canvas text-ink"} min-h-dvh px-5 pb-6 md:px-8 lg:px-12`} style={{ paddingTop: "calc(20px + var(--sa-top))" }}>
      <div className="mb-5 flex items-center justify-between lg:mb-8">
        <HoldToExit><Wordmark variant={dark ? "horizontal-white" : "horizontal"} height={24} /></HoldToExit>
        <span className="wordmark-sub hidden md:inline" style={{ color: dark ? "#bdbab3" : undefined }}>Service Center · Al Qusais</span>
      </div>
      {children}
    </div>
  );
}
