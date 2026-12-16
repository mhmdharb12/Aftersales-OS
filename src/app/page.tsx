import Link from "next/link";

// Demo index: every entry point in one place for testers. Replace with a real landing later.
const groups = {
  Client: [["/book", "Book a visit"], ["/kiosk", "Walk-in kiosk"], ["/verify", "Verify phone (OTP)"]],
  Staff: [["/staff/login", "Staff sign in"], ["/staff/tap", "Tap a tag"], ["/download", "Download the phone and tablet apps"]],
  Displays: [["/display/queue", "Queue display"], ["/tv", "Queue on a TV (LG and other smart TVs)"], ["/device?change=1", "Tablet setup (pick the screen)"]],
  System: [["/api/health", "Health check"]],
};

export default function Home() {
  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Aftersales OS · demo</h1>
      {Object.entries(groups).map(([g, links]) => (
        <section key={g}>
          <h2 className="mb-2 text-sm font-medium uppercase text-muted">{g}</h2>
          <ul className="space-y-1">
            {links.map(([href, label]) => (
              <li key={href}><Link className="text-primary underline" href={href}>{label}</Link></li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
