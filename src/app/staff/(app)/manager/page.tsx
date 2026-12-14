import { requireStaff } from "@/lib/auth/session";
import { ScreenPlaceholder } from "@/components/shell/ScreenPlaceholder";
import { LiveRefresh } from "@/components/live/LiveRefresh";

export const metadata = { title: "Store manager dashboard" };

export default async function Page() {
  await requireStaff(["store_manager", "admin"]);
  return (
    <>
      <LiveRefresh />
      <ScreenPlaceholder
        title="Store manager dashboard"
        purpose="Queue, jobs by status, overdue SLAs, ratings, full job timeline."
        scenes="16"
      />
    </>
  );
}
