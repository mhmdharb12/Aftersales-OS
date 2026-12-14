/**
 * Demo seed data → SQL on stdout. Applied with `npm run db:seed:local` / `db:seed:remote`.
 * Idempotent: wipes the seeded tenant's catalogue/staff/templates/rules and inserts them again.
 * Never touches jobs, clients or bookings (except with --reset-demo, which clears the demo floor).
 *
 * Staff PIN for every demo user: DEMO_PIN env var, default 1234.
 */
import { hashPin } from "../src/lib/auth/crypto";
import { TEMPLATES } from "../src/lib/messaging/templates";

const TENANT = "jashanmal";
const PIN = process.env.DEMO_PIN ?? "1234";
const resetDemo = process.argv.includes("--reset-demo");

const q = (v: unknown): string => {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "1" : "0";
  if (typeof v === "object") return q(JSON.stringify(v));
  return `'${String(v).replace(/'/g, "''")}'`;
};
const rows: string[] = [];
const insert = (table: string, obj: Record<string, unknown>) =>
  rows.push(`INSERT INTO ${table} (${Object.keys(obj).join(", ")}) VALUES (${Object.values(obj).map(q).join(", ")});`);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
// Stable ids so re-seeding keeps references valid.
const sid = (...parts: string[]) => parts.map(slug).join("_");

// Brands: Jashanmal distribution portfolio + ECOVACS. Product types are representative.
// * = large appliance, home-visit item.
const BRANDS: [string, string, string[]][] = [
  ["Delsey Paris", "Luggage", ["Cabin trolley (hard-shell)", "Check-in trolley", "Soft-side trolley", "Backpack"]],
  ["Echolac", "Luggage", ["Cabin trolley", "Check-in trolley", "Luggage set"]],
  ["Victorinox", "Travel gear and knives", ["Cabin trolley", "Check-in trolley", "Business backpack", "Swiss Army knife"]],
  ["Wenger", "Travel gear and knives", ["Laptop backpack", "Rolling laptop case", "Pocket knife"]],
  ["Piquadro", "Business bags", ["Briefcase", "Laptop backpack", "Cabin trolley", "Wallet"]],
  ["Eastpak", "Bags", ["Backpack", "Travel duffel", "Wheeled bag"]],
  ["JanSport", "Bags", ["Backpack", "Laptop backpack"]],
  ["De'Longhi", "Coffee and home appliances", ["Espresso machine", "Bean-to-cup machine", "Kettle", "Toaster", "Portable air conditioner"]],
  ["Kenwood", "Kitchen appliances", ["Stand mixer", "Food processor", "Blender", "Hand mixer", "Kettle"]],
  ["Bertazzoni", "Cooking appliances", ["Range cooker*", "Built-in oven*", "Hob*", "Cooker hood*"]],
  ["Hoover", "Cleaning appliances", ["Cordless stick vacuum", "Cylinder vacuum", "Upright vacuum"]],
  ["Electrolux", "Home appliances", ["Washing machine*", "Refrigerator*", "Oven*", "Cordless vacuum"]],
  ["Russell Hobbs", "Small appliances", ["Kettle", "Toaster", "Iron", "Blender"]],
  ["BaByliss", "Haircare", ["Hair dryer", "Straightener", "Curling tong", "Clipper"]],
  ["ECOVACS", "Home robotics", ["Robot vacuum", "Window-cleaning robot"]],
];

// Proposed SLA defaults from the blueprint; demo_minutes makes reminders fire on stage.
const SLA: [string, string, number, string | null, number, boolean][] = [
  // waitingOn, ownerRole, minutes, escalateTo, demoMinutes, workingHoursOnly
  ["token_called", "advisor", 10, "store_manager", 3, false],
  ["inspection_start", "technician", 240, "supervisor", 4, true],
  ["supervisor_decision", "supervisor", 240, "store_manager", 4, true],
  ["brand_decision", "brand", 960, "store_manager", 4, true], // 2 working days of 8h
  ["brand_info_request", "supervisor", 480, "store_manager", 4, true],
  ["client_quote_approval", "client", 4320, "comms", 5, false],
  ["qa", "supervisor", 120, "store_manager", 3, true],
  ["collection", "client", 20160, "comms", 10, false],
  ["client_reply", "comms", 15, "store_manager", 2, true],
];

async function main() {
  rows.push("PRAGMA defer_foreign_keys = ON;");
  if (resetDemo) {
    for (const t of ["feedback", "payments", "quote_lines", "quotes", "claims", "escalations", "job_events", "notifications", "sla_timers", "files"])
      rows.push(`DELETE FROM ${t};`);
    rows.push(`UPDATE tags SET job_id = NULL, state = 'free', paired_at = NULL, paired_by = NULL WHERE tenant_id = ${q(TENANT)};`);
    for (const t of ["messages", "jobs", "devices", "bookings", "otps", "counters", "clients"])
      rows.push(`DELETE FROM ${t} WHERE tenant_id = ${q(TENANT)};`);
  }
  for (const t of ["message_templates", "sla_rules"]) rows.push(`DELETE FROM ${t} WHERE tenant_id = ${q(TENANT)};`);

  rows.push(`INSERT OR REPLACE INTO tenants (id, name, logo_url, theme, domain, languages, default_language, features, created_at) VALUES (${[
    TENANT, "Jashanmal", null, {}, null, ["en", "ar"], "en", { homeVisit: true, payments: true }, Date.now(),
  ].map(q).join(", ")});`);

  const branchId = sid("branch", "alq");
  rows.push(`INSERT OR REPLACE INTO branches (id, tenant_id, code, name, address, map_url, phone, hours, slot_rules, timezone, created_at) VALUES (${[
    branchId, TENANT, "ALQ", "Al Qusais", "Jashanmal Service Center, Al Qusais, Dubai (address to confirm)", null, null,
    // Opening hours are placeholders until Jashanmal confirms them.
    Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, ["09:00", "18:00"]])),
    { slotMinutes: 20, perSlot: 2, checkInWindowMinutes: 15 }, "Asia/Dubai", Date.now(),
  ].map(q).join(", ")});`);

  for (const [name, category, products] of BRANDS) {
    const brandId = sid("brand", name);
    rows.push(`INSERT OR REPLACE INTO brands (id, tenant_id, slug, name, category, logo_url, warranty_months, warranty_terms, claim_sla_hours) VALUES (${[
      brandId, TENANT, slug(name), name, category, null, 24, null, 16,
    ].map(q).join(", ")});`);
    for (const p of products) {
      const home = p.endsWith("*");
      const pname = p.replace(/\*$/, "");
      rows.push(`INSERT OR REPLACE INTO product_types (id, brand_id, name, home_visit) VALUES (${[
        sid("pt", name, pname), brandId, pname, home,
      ].map(q).join(", ")});`);
    }
  }

  // Demo cast (generic names; rename to the real cast before the pitch).
  const staff: [string, string, string, boolean, string | null][] = [
    // name, role, teamLabel, clientFacing, brand
    ["Aisha (Front counter)", "advisor", "Front counter", true, null],
    ["Karim (Front counter)", "advisor", "Front counter", true, null],
    ["Ravi (Technician)", "technician", "Technician", false, null],
    ["Joseph (Technician)", "technician", "Technician", false, null],
    ["Omar (Line manager)", "supervisor", "Service supervisor", true, null],
    ["Maria (Comms)", "comms", "Customer care", false, null],
    ["Store Manager", "store_manager", "Store management", false, null],
    ["Delsey Principal", "brand", "Delsey Paris", false, "Delsey Paris"],
    ["Victorinox Principal", "brand", "Victorinox", false, "Victorinox"],
    ["Admin", "admin", "Admin", false, null],
  ];
  for (const [name, role, team, cf, brand] of staff) {
    rows.push(`INSERT OR REPLACE INTO users (id, tenant_id, branch_id, role, name, team_label, phone, email, client_facing, brand_id, pin_hash, active, created_at) VALUES (${[
      sid("user", name), TENANT, brand ? null : branchId, role, name, team, null, null, cf,
      brand ? sid("brand", brand) : null, await hashPin(PIN), true, Date.now(),
    ].map(q).join(", ")});`);
  }

  for (const t of TEMPLATES) {
    insert("message_templates", {
      tenant_id: TENANT, code: t.code, language: "en", trigger: t.trigger, body: t.body,
      waba_template: `aos_${t.code.toLowerCase()}`, waba_button: t.wabaButton ?? null,
    });
  }

  for (const [waitingOn, owner, minutes, escalate, demo, wh] of SLA) {
    insert("sla_rules", {
      tenant_id: TENANT, waiting_on: waitingOn, owner_role: owner, duration_minutes: minutes,
      working_hours_only: wh, reminder_pct: 75, escalate_to_role: escalate, demo_minutes: demo,
    });
  }

  process.stdout.write(rows.join("\n") + "\n");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
