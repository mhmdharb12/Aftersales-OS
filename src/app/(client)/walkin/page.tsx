import { currentTenantId } from "@/lib/db";
import { Intake } from "../_lib/Intake";
import { catalogue, dateOptions } from "../_lib/catalogue";

export const metadata = { title: "Join the queue" };

/** Target of the QR code at the entrance (scene 2). */
export default async function Page() {
  return <Intake mode="walkin" allowModes={false} brands={await catalogue(currentTenantId())} dates={dateOptions()} />;
}
