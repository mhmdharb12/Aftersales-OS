export const STAFF_ROLES = [
  { code: "advisor", label: "Service advisor", home: "/staff/advisor" },
  { code: "technician", label: "Technician", home: "/staff/technician" },
  { code: "supervisor", label: "Line manager", home: "/staff/supervisor" },
  { code: "comms", label: "Comms team", home: "/staff/inbox" },
  { code: "store_manager", label: "Store manager", home: "/staff/manager" },
  { code: "brand", label: "Brand principal", home: "/staff/brand" },
  { code: "admin", label: "Admin", home: "/staff/manager" },
] as const;

export type StaffRole = (typeof STAFF_ROLES)[number]["code"];
export const STAFF_ROLE_CODES = STAFF_ROLES.map((r) => r.code) as [StaffRole, ...StaffRole[]];
export const roleHome = (role: StaffRole) => STAFF_ROLES.find((r) => r.code === role)!.home;

/** Which staff routes each role may open. Admin and store manager see everything. */
export const ROLE_ACCESS: Record<string, StaffRole[]> = {
  "/staff/advisor": ["advisor", "supervisor", "store_manager", "admin"],
  "/staff/technician": ["technician", "supervisor", "store_manager", "admin"],
  "/staff/supervisor": ["supervisor", "store_manager", "admin"],
  "/staff/inbox": ["comms", "supervisor", "store_manager", "admin"],
  "/staff/manager": ["store_manager", "admin"],
  "/staff/brand": ["brand", "admin"],
  "/staff/jobs": ["advisor", "technician", "supervisor", "comms", "store_manager", "admin"],
};
