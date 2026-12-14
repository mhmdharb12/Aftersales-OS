import { requireStaff } from "@/lib/auth/session";
import { ScreenPlaceholder } from "@/components/shell/ScreenPlaceholder";
import { LiveRefresh } from "@/components/live/LiveRefresh";

export const metadata = { title: "Comms" };

export default async function Page() {
  await requireStaff(["comms", "supervisor", "store_manager", "admin"]);
  return (
    <>
      <LiveRefresh />
      <ScreenPlaceholder
        title="Comms: shared WhatsApp inbox"
        purpose="All client replies matched to their open job by phone, job timeline beside the chat, reply, assign, internal note, manual update."
        scenes="10"
      />
    </>
  );
}
