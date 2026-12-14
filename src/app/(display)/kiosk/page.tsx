import { DisplayShell } from "@/components/shell/DisplayShell";
import { LiveRefresh } from "@/components/live/LiveRefresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kiosk" };

export default function Page() {
  return (
    <DisplayShell>
      <LiveRefresh />
      <h1 className="text-4xl font-semibold">Kiosk</h1>
      <p className="mt-4 opacity-80">Walk-in: enter phone, verify, get a WI token on WhatsApp; or scan the entrance QR.</p>
    </DisplayShell>
  );
}
