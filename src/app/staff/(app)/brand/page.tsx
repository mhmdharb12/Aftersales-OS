import { requireStaff } from "@/lib/auth/session";
import { ScreenPlaceholder } from "@/components/shell/ScreenPlaceholder";
import { LiveRefresh } from "@/components/live/LiveRefresh";

export const metadata = { title: "Brand principal" };

export default async function Page() {
  await requireStaff(["brand", "admin"]);
  return (
    <>
      <LiveRefresh />
      <ScreenPlaceholder
        title="Brand principal: warranty claims"
        purpose="Claims for my brand only, with photos, invoice and findings; approve, reject with reason, or ask for info; SLA countdown."
        scenes="7, 8"
      />
    </>
  );
}
