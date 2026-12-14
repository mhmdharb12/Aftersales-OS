/** Stand-in for screens not built yet. Links to the matching canvas artboard in docs/design.md. */
export function ScreenPlaceholder({ title, purpose, scenes }: { title: string; purpose: string; scenes?: string }) {
  return (
    <section className="card border-dashed" style={{ borderStyle: "dashed" }}>
      <p className="eyebrow">Screen placeholder · design in docs/design.md</p>
      <h1 className="h2 mt-1">{title}</h1>
      <p className="muted mt-2 body-sm">{purpose}</p>
      {scenes && <p className="subtle mt-2 text-xs">Demo scenes: {scenes}</p>}
    </section>
  );
}
