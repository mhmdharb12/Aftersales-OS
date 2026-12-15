export const STAFF_ROLES = [
  { code: "advisor", label: "Service advisor", home: "/staff/advisor" },
  { code: "sales", label: "Sales counter", home: "/staff/sales" },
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
  "/staff/sales": ["sales", "store_manager", "admin"],
  "/staff/jobs": ["advisor", "technician", "supervisor", "comms", "store_manager", "admin"],
};

/**
 * Who may ACT in each area. Viewing follows ROLE_ACCESS (line manager and store manager can open
 * other roles' screens), but only the owner of a step can press its buttons. Admin can do all.
 */
export const ACTS = {
  desk: ["advisor", "admin"],
  workshop: ["technician", "admin"],
  line: ["supervisor", "admin"],
  inbox: ["comms", "admin"],
  release: ["supervisor", "store_manager", "admin"],
  manager: ["store_manager", "admin"],
  brand: ["brand", "admin"],
  sales: ["sales", "admin"],
} as const satisfies Record<string, readonly StaffRole[]>;
export type ActArea = keyof typeof ACTS;
export const canAct = (role: string, area: ActArea) => (ACTS[area] as readonly string[]).includes(role);
export const AREA_OWNER: Record<ActArea, string> = {
  desk: "the service advisor", workshop: "the technician", line: "the line manager", inbox: "the comms team",
  release: "the line manager", manager: "the store manager", brand: "the brand principal", sales: "the sales counter",
};
