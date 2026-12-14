import { requireStaff } from "@/lib/auth/session";
import { ScreenPlaceholder } from "@/components/shell/ScreenPlaceholder";
import { LiveRefresh } from "@/components/live/LiveRefresh";

export const metadata = { title: "Advisor" };

export default async function Page() {
  await requireStaff(["advisor", "supervisor", "store_manager", "admin"]);
  return (
    <>
      <LiveRefresh />
      <ScreenPlaceholder
        title="Advisor: queue board, check-in, collection desk"
        purpose="Call tokens (time slots first), scan the client's QR token, check-in form with photos and signature, triage (warranty → covered → quick fix), pair RFID tag, collection with OTP."
        scenes="3, 4, 5, 15"
      />
    </>
  );
}
