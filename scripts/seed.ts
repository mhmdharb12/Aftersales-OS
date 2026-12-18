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

// Dummy spare parts per product type (picked by keyword). Each part brings its labour line.
// Real parts and prices come from the admin panel / ERP later. [part, price, labour, labour price]
type P = [string, number, string, number];
const PARTS: [RegExp, P[]][] = [
  [/window-cleaning/i, [["Cleaning pads (pair)", 40, "Fit pads", 10], ["Safety tether", 30, "Fit tether", 10], ["Battery", 220, "Battery swap", 40]]],
  [/trolley|luggage|wheeled|rolling/i, [["Wheel (single)", 45, "Fit wheel", 30], ["Wheel set (4)", 160, "Fit wheel set", 60], ["Telescopic handle", 120, "Fit handle", 50], ["Zipper slider", 25, "Fit slider", 20], ["Zipper (full length)", 80, "Replace zipper", 60], ["Carry handle", 35, "Fit carry handle", 20], ["TSA lock", 70, "Fit lock", 30], ["Corner guard", 30, "Fit corner guard", 15]]],
  [/knife/i, [["Blade", 50, "Fit blade", 25], ["Scale (side cover)", 40, "Fit scale", 20], ["Spring", 30, "Fit spring", 30]]],
  [/wallet/i, [["Zip", 20, "Replace zip", 20], ["Stitching kit", 10, "Re-stitch", 40]]],
  [/backpack|duffel|bag|briefcase|case/i, [["Zipper slider", 25, "Fit slider", 20], ["Zipper (full length)", 70, "Replace zipper", 50], ["Shoulder strap", 60, "Fit strap", 25], ["Buckle", 15, "Fit buckle", 10], ["Top handle", 35, "Fit handle", 20], ["Lining patch", 20, "Lining repair", 40]]],
  [/espresso|bean-to-cup/i, [["Brew group", 280, "Fit brew group", 80], ["Pump", 180, "Replace pump", 90], ["Steam wand", 75, "Fit steam wand", 40], ["Gasket set", 35, "Replace gaskets", 40], ["Descaler", 45, "Descale service", 60], ["Water tank", 90, "Fit tank", 20], ["Grinder burr set", 160, "Replace burrs", 70], ["Grinder motor", 240, "Replace grinder motor", 90], ["Bean hopper lid", 30, "Fit lid", 10], ["Bean hopper", 85, "Fit hopper", 20], ["Thermoblock", 320, "Replace thermoblock", 110], ["Boiler", 360, "Replace boiler", 120], ["Heating element", 140, "Replace element", 80], ["Thermostat", 60, "Replace thermostat", 50], ["Temperature sensor (NTC)", 55, "Replace sensor", 45], ["Flowmeter", 95, "Replace flowmeter", 50], ["Solenoid valve", 110, "Replace valve", 60], ["Pressure valve", 70, "Replace valve", 50], ["Drip tray", 40, "Fit drip tray", 10], ["Drip tray grille", 20, "Fit grille", 5], ["Grounds container", 45, "Fit container", 10], ["Milk frother", 120, "Fit frother", 30], ["Milk carafe", 150, "Fit carafe", 10], ["Milk tube", 15, "Fit tube", 10], ["Cappuccino nozzle", 55, "Fit nozzle", 20], ["Coffee spout", 50, "Fit spout", 20], ["Brew unit piston seal", 25, "Replace seal", 40], ["O-ring kit", 20, "Replace O-rings", 30], ["Water filter", 45, "Fit filter", 5], ["Tank valve", 30, "Fit valve", 20], ["Hoses kit", 40, "Replace hoses", 50], ["Power board", 280, "Replace power board", 90], ["Control panel", 220, "Replace control panel", 70], ["Display", 190, "Replace display", 60], ["Power cord", 40, "Replace cord", 30], ["Main switch", 35, "Replace switch", 30], ["Gear motor", 170, "Replace gear motor", 80], ["Microswitch", 25, "Replace microswitch", 30], ["Fuse", 10, "Replace fuse", 20], ["Cup warmer plate", 45, "Fit plate", 20]]],
  [/air conditioner/i, [["Fan motor", 220, "Replace fan motor", 120], ["Remote control", 60, "Pair remote", 10], ["Exhaust hose", 80, "Fit hose", 20]]],
  [/kettle/i, [["Power base", 60, "Fit base", 30], ["Lid hinge", 30, "Fit hinge", 25], ["Heating element", 90, "Replace element", 40]]],
  [/toaster/i, [["Lever mechanism", 50, "Replace mechanism", 40], ["Heating element", 70, "Replace element", 40], ["Crumb tray", 20, "Fit tray", 10]]],
  [/mixer|processor|blender/i, [["Motor brush set", 40, "Replace brushes", 50], ["Drive coupling", 35, "Fit coupling", 30], ["Blade assembly", 85, "Fit blades", 30], ["Speed switch", 55, "Replace switch", 40], ["Bowl", 120, "Fit bowl", 15]]],
  [/vacuum/i, [["Battery", 260, "Battery swap", 40], ["Brush roll", 90, "Fit brush roll", 25], ["Filter set", 45, "Fit filters", 10], ["Charging dock", 180, "Set up dock", 20], ["Side brush", 25, "Fit side brush", 10]]],
  [/iron/i, [["Soleplate", 80, "Replace soleplate", 40], ["Power cord", 40, "Replace cord", 30], ["Thermostat", 50, "Replace thermostat", 40]]],
  [/dryer|straightener|curling|clipper/i, [["Power cord", 45, "Replace cord", 30], ["Heating element", 70, "Replace element", 40], ["Blade set", 60, "Fit blades", 20], ["Switch", 35, "Replace switch", 30]]],
  [/cooker|oven|hob|hood|washing|refrigerator/i, [["Thermostat", 140, "Replace thermostat", 120], ["Door seal", 110, "Replace seal", 90], ["Igniter", 70, "Replace igniter", 80], ["Fan motor", 260, "Replace fan motor", 150], ["Control board", 650, "Replace control board", 200]]],
];
const partsFor = (product: string): P[] => PARTS.find(([re]) => re.test(product))?.[1] ?? [["Spare part", 50, "Fit part", 40]];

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
    branchId, TENANT, "ALQ", "Al Qusais", "Jashanmal Service Center, Al Qusais, Dubai (address to confirm)",
    // Google Maps search until Jashanmal shares the exact pin.
    "https://maps.google.com/?q=Jashanmal+Service+Center+Al+Qusais+Dubai", null,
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
      for (const [part, price, labour, labourPrice] of partsFor(pname))
        rows.push(`INSERT OR REPLACE INTO parts (id, tenant_id, product_type_id, name, price, labour_name, labour_price, active) VALUES (${[
          sid("part", name, pname, part), TENANT, sid("pt", name, pname), part, price, labour, labourPrice, true,
        ].map(q).join(", ")});`);
    }
  }

  // Demo cast (generic names; rename to the real cast before the pitch).
  const staff: [string, string, string, boolean, string | null][] = [
    // name, role, teamLabel, clientFacing, brand
    ["Aisha (Front counter)", "advisor", "Front counter", true, null],
    ["Karim (Front counter)", "advisor", "Front counter", true, null],
    ["Nadia (Sales counter)", "sales", "Sales counter", true, null],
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
