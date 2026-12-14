import { DisplayShell } from "@/components/shell/DisplayShell";
import { currentTenantId } from "@/lib/db";
import { appUrl } from "@/lib/links";
import { qrSvg } from "@/lib/qr";
import { Intake } from "@/app/(client)/_lib/Intake";
import { catalogue, dateOptions } from "@/app/(client)/_lib/catalogue";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kiosk" };

/** Entrance kiosk: scan with your phone, or type your number here. Never keeps a client signed in. */
export default async function Page() {
  const svg = await qrSvg(`${await appUrl()}/walkin`);
  return (
    <DisplayShell>
      <div className="mx-auto grid max-w-5xl gap-10 md:grid-cols-[1fr_360px]">
        <div className="card p-8">
          <Intake mode="walkin" kiosk allowModes={false} brands={await catalogue(currentTenantId())} dates={dateOptions()} />
        </div>
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="h2">Or scan with your phone</div>
          <div className="card w-full p-5" dangerouslySetInnerHTML={{ __html: svg }} />
          <p className="muted">Get your token on WhatsApp in seconds. Booked a time? Scan too, and we&apos;ll check you in.</p>
        </div>
      </div>
    </DisplayShell>
  );
}
