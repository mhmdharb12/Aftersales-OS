/** Full-screen frame. `tone="dark"` for the queue TV, `light` (default) for the kiosk. */
export function DisplayShell({ children, tone = "light" }: { children: React.ReactNode; tone?: "light" | "dark" }) {
  return (
    <div className={tone === "dark" ? "min-h-dvh bg-ink p-12 text-white" : "min-h-dvh bg-canvas p-12 text-ink"}>
      <div className="mb-10 flex items-center justify-between">
        <span className="wordmark" style={{ fontSize: 26, color: tone === "dark" ? "#fff" : undefined }}>Jashanmal</span>
        <span className="wordmark-sub" style={{ color: tone === "dark" ? "#bdbab3" : undefined }}>Service Center · Al Qusais</span>
      </div>
      {children}
    </div>
  );
}
