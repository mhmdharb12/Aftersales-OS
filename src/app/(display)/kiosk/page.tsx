import { DisplayShell } from "@/components/shell/DisplayShell";
import { currentTenantId } from "@/lib/db";
import { appUrl } from "@/lib/links";
import { qrSvg } from "@/lib/qr";
import { Intake } from "@/app/(client)/_lib/Intake";
import { catalogue, dateOptions } from "@/app/(client)/_lib/catalogue";
import { Appointment } from "./Appointment";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kiosk" };

/** Entrance kiosk: scan with your phone, or type your number here. Never keeps a client signed in. */
export default async function Page() {
  const svg = await qrSvg(`${await appUrl()}/walkin`);
  return (
    <DisplayShell>
      <div className="mx-auto grid max-w-5xl items-start gap-6 md:grid-cols-[minmax(0,1fr)_260px] lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-10">
        <div className="min-w-0">
        <Appointment />
        <div className="card p-5 md:p-6 lg:p-8" style={{ ["--foot-bg" as string]: "var(--surface)" }}>
          <Intake mode="walkin" kiosk allowModes={false} brands={await catalogue(currentTenantId())} dates={dateOptions()} />
        </div>
        </div>
        <div className="hidden flex-col items-center gap-3 text-center md:flex">
          <div className="h3">Or scan with your phone</div>
          <div className="card w-full p-4" dangerouslySetInnerHTML={{ __html: svg }} />
          <p className="muted body-sm">Get your token on WhatsApp in seconds. Booked a time? Tap “Have an appointment?” and show your WhatsApp QR code.</p>
        </div>
      </div>
    </DisplayShell>
  );
}
