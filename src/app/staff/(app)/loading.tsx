/** Shown the instant a staff screen is opened, while its data loads. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
      <div className="skel" style={{ height: 64 }} />
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4"><div className="skel" style={{ height: 160 }} /><div className="skel" style={{ height: 120 }} /></div>
        <div className="skel" style={{ height: 240 }} />
      </div>
    </div>
  );
}
