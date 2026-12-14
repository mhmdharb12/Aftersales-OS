import { STAFF_ROLES, ROLE_ACCESS } from "@/lib/domain/roles";
import type { StaffSession } from "@/lib/auth/session";
import { StaffNav, type Section } from "./StaffNav";

/** Short, icon-backed names for each staff area (fit a phone's floating menu and an 8.7" tablet bar). */
const SECTIONS: Section[] = [
  { href: "/staff/advisor", label: "Front desk", icon: "desk" },
  { href: "/staff/technician", label: "Workshop", icon: "wrench" },
  { href: "/staff/supervisor", label: "Board", icon: "board" },
  { href: "/staff/inbox", label: "Inbox", icon: "inbox" },
  { href: "/staff/manager", label: "Dashboard", icon: "chart" },
  { href: "/staff/brand", label: "Claims", icon: "shield" },
];

/** Staff chrome: top bar with role tabs on tablets and desktops, floating bottom menu on phones. */
export function StaffShell({ staff, children }: { staff: StaffSession; children: React.ReactNode }) {
  const sections = SECTIONS.filter((s) => ROLE_ACCESS[s.href]?.includes(staff.role));
  const role = STAFF_ROLES.find((r) => r.code === staff.role);
  return (
    <StaffNav sections={sections} home={role?.home ?? sections[0]?.href ?? "/staff"} roleLabel={role?.label ?? ""} name={staff.name} canTap={staff.role !== "brand"}>
      {children}
    </StaffNav>
  );
}
