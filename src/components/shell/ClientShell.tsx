/** Mobile-first client page frame (opened from WhatsApp links). Placeholder visuals. */
export function ClientShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-md bg-surface">
      <header className="bg-primary px-4 py-4 text-primary-contrast">
        <span className="font-semibold">Jashanmal Service Center</span>
      </header>
      <main className="p-4">{children}</main>
    </div>
  );
}
