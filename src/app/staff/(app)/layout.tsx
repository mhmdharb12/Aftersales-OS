import { requireStaff } from "@/lib/auth/session";
import { StaffShell } from "@/components/shell/StaffShell";

export const dynamic = "force-dynamic";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  return <StaffShell staff={staff}>{children}</StaffShell>;
}
