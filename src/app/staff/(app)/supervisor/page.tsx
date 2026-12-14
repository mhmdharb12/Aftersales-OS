import { requireStaff } from "@/lib/auth/session";
import { ScreenPlaceholder } from "@/components/shell/ScreenPlaceholder";
import { LiveRefresh } from "@/components/live/LiveRefresh";

export const metadata = { title: "Line manager" };

export default async function Page() {
  await requireStaff(["supervisor", "store_manager", "admin"]);
  return (
    <>
      <LiveRefresh />
      <ScreenPlaceholder
        title="Line manager: approvals inbox and workshop board"
        purpose="Escalations, warranty claim vs paid quote decision, quote approval, QA checklist, reassign jobs, SLA breaches."
        scenes="7, 9, 14"
      />
    </>
  );
}
