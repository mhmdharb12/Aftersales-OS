/** Stand-in for screens the UI/UX work delivers. Shows what the screen is for so the route map is testable. */
export function ScreenPlaceholder({ title, purpose, scenes }: { title: string; purpose: string; scenes?: string }) {
  return (
    <section className="rounded-card border border-dashed border-border bg-surface p-6">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">Screen placeholder</p>
      <h1 className="mt-1 text-xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted">{purpose}</p>
      {scenes && <p className="mt-2 text-xs text-muted">Demo scenes: {scenes}</p>}
    </section>
  );
}
