import { STAFF_ROLES, ROLE_ACCESS } from "@/lib/domain/roles";
import type { StaffSession } from "@/lib/auth/session";
import { myNotifications } from "@/lib/jobs/board";
import { waitingConversations } from "@/lib/messaging/inbox";
import { StaffNav, type Section } from "./StaffNav";

/** Short, icon-backed names for each staff area (fit a phone's floating menu and an 8.7" tablet bar). */
const SECTIONS: Section[] = [
  { href: "/staff/advisor", label: "Front desk", icon: "desk" },
  { href: "/staff/sales", label: "Sales", icon: "receipt" },
  { href: "/staff/technician", label: "Workshop", icon: "wrench" },
  { href: "/staff/supervisor", label: "Board", icon: "board" },
    { href: "/staff/manager", label: "Dashboard", icon: "chart" },
  { href: "/staff/brand", label: "Claims", icon: "shield" },
];

/** Staff chrome: top bar with role tabs on tablets and desktops, floating bottom menu on phones. */
export async function StaffShell({ staff, children }: { staff: StaffSession; children: React.ReactNode }) {
  // Client messages have their own button next to the bell (not a tab), except for the comms team whose home it is.
  const sections = [...SECTIONS, ...(staff.role === "comms" ? [{ href: "/staff/inbox", label: "Inbox", icon: "inbox" } as Section] : [])].filter((s) => ROLE_ACCESS[s.href]?.includes(staff.role));
  const role = STAFF_ROLES.find((r) => r.code === staff.role);
  const inbox = ROLE_ACCESS["/staff/inbox"]?.includes(staff.role);
  // Alerts and the messages count load together: one round trip each, in parallel.
  const [rows, waiting] = await Promise.all([
    myNotifications(staff.tenantId, staff.userId, staff.role, 30),
    inbox ? waitingConversations(staff.tenantId) : Promise.resolve(null),
  ]);
  const alerts = rows.map((n) => ({ id: n.id, title: n.title, body: n.body, jobId: n.jobId, kind: n.kind, at: n.createdAt.toISOString() }));
  return (
    <StaffNav sections={sections} home={role?.home ?? sections[0]?.href ?? "/staff"} roleLabel={role?.label ?? ""} name={staff.name} canTap={staff.role !== "brand"} alerts={alerts} messages={waiting}>
      {children}
    </StaffNav>
  );
}
