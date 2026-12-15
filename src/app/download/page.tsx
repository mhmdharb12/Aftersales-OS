import { buttonClass } from "@/components/ui/Button";
import { Wordmark } from "@/components/ui/Shell";

export const metadata = { title: "Download the apps" };

/**
 * Open this page on the phone or tablet and tap the right app. Plain <a download> links, not
 * next/link: a client-side navigation would fetch the APK as page data and hang on a spinner.
 */
export default function Page() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-5 pb-8" style={{ paddingTop: "calc(32px + var(--sa-top))" }}>
      <Wordmark sub="Aftersales OS" height={18} />
      <h1 className="h2">Download the apps</h1>
      <div className="card flex flex-col gap-3">
        <span className="eyebrow">Staff phones</span>
        <p className="body-sm muted">Phone layout with the floating menu and phone NFC for tags.</p>
        <a href="/download/staff-app.apk" download className={buttonClass({ size: "lg", block: true })}>Phone app</a>
      </div>
      <div className="card flex flex-col gap-3">
        <span className="eyebrow">Tablets (kiosk)</span>
        <p className="body-sm muted">Full screen, stays on, can be the tablet&apos;s home app. Set each tablet to front desk, client kiosk, queue display or workshop.</p>
        <a href="/download/tablet-app.apk" download className={buttonClass({ size: "lg", block: true })}>Tablet app</a>
      </div>
    </main>
  );
}
