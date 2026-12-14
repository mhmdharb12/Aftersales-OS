import { requireStaff } from "@/lib/auth/session";
import { ScreenPlaceholder } from "@/components/shell/ScreenPlaceholder";
import { LiveRefresh } from "@/components/live/LiveRefresh";

export const metadata = { title: "Technician" };

export default async function Page() {
  await requireStaff(["technician", "supervisor", "store_manager", "admin"]);
  return (
    <>
      <LiveRefresh />
      <ScreenPlaceholder
        title="Technician: my jobs"
        purpose="Jobs assigned to me; tap a tag to open a job; start inspection, findings and photos, propose parts and labour, escalate, start repair, repair done."
        scenes="6, 9, 13"
      />
    </>
  );
}
