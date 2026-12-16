// Data model from the system blueprint, on Cloudflare D1 (SQLite) via Drizzle.
// Every business record carries tenant_id so the product can be white-labelled later.
// Change this file, then run `npm run db:generate` to create a new migration.
import { sql } from "drizzle-orm";
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { STATUS_CODES } from "../domain/statuses";
import { STAFF_ROLE_CODES } from "../domain/roles";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);
const tenantId = () =>
  text("tenant_id")
    .notNull()
    .references(() => tenants.id);
const json = <T>(name: string) => text(name, { mode: "json" }).$type<T>();

// ─── Platform ────────────────────────────────────────────────────────────────

export const tenants = sqliteTable("tenants", {
  id: text("id").primaryKey(), // slug, e.g. "jashanmal"
  name: text("name").notNull(),
  logoUrl: text("logo_url"),
  /** Brand colours and other theme overrides, merged over design tokens. */
  theme: json<Record<string, string>>("theme"),
  domain: text("domain"),
  languages: json<string[]>("languages").notNull().default(["en"]),
  defaultLanguage: text("default_language").notNull().default("en"),
  /** Feature toggles (admin panel later). */
  features: json<Record<string, boolean>>("features").notNull().default({}),
  createdAt: createdAt(),
});

export const branches = sqliteTable("branches", {
  id: id(),
  tenantId: tenantId(),
  code: text("code").notNull(), // e.g. "ALQ"
  name: text("name").notNull(),
  address: text("address"),
  mapUrl: text("map_url"),
  phone: text("phone"),
  /** { mon: ["09:00","21:00"], ... } */
  hours: json<Record<string, [string, string] | null>>("hours"),
  /** Slot length, capacity per slot, check-in window. */
  slotRules: json<{ slotMinutes: number; perSlot: number; checkInWindowMinutes: number }>("slot_rules"),
  timezone: text("timezone").notNull().default("Asia/Dubai"),
  createdAt: createdAt(),
});

// ─── Catalogue ───────────────────────────────────────────────────────────────

export const brands = sqliteTable(
  "brands",
  {
    id: id(),
    tenantId: tenantId(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    category: text("category").notNull(),
    logoUrl: text("logo_url"),
    warrantyMonths: integer("warranty_months").notNull().default(24),
    warrantyTerms: text("warranty_terms"),
    /** Brand decision SLA in working hours. */
    claimSlaHours: integer("claim_sla_hours").notNull().default(16),
  },
  (t) => [uniqueIndex("brands_tenant_slug").on(t.tenantId, t.slug)],
);

export const productTypes = sqliteTable("product_types", {
  id: id(),
  brandId: text("brand_id")
    .notNull()
    .references(() => brands.id),
  name: text("name").notNull(),
  homeVisit: integer("home_visit", { mode: "boolean" }).notNull().default(false),
});

/** Spare parts per product type, each with the labour it needs. Seeded with demo values; the admin panel edits them later (ERP later). */
export const parts = sqliteTable("parts", {
  id: id(),
  tenantId: tenantId(),
  productTypeId: text("product_type_id")
    .notNull()
    .references(() => productTypes.id),
  name: text("name").notNull(),
  price: real("price").notNull(),
  labourName: text("labour_name"),
  labourPrice: real("labour_price").notNull().default(0),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

// ─── People ──────────────────────────────────────────────────────────────────

export const users = sqliteTable(
  "users",
  {
    id: id(),
    tenantId: tenantId(),
    branchId: text("branch_id").references(() => branches.id),
    role: text("role", { enum: STAFF_ROLE_CODES }).notNull(),
    name: text("name").notNull(),
    /** Team name shown to clients when the person is not client-facing. */
    teamLabel: text("team_label"),
    phone: text("phone"),
    email: text("email"),
    /** Name shown to clients (front counter, delivery, home-visit techs, messaging supervisor). */
    clientFacing: integer("client_facing", { mode: "boolean" }).notNull().default(false),
    /** Brand principals only see their brand's claims. */
    brandId: text("brand_id").references(() => brands.id),
    /** PBKDF2 hash of the staff PIN (demo login). SSO can replace this later. */
    pinHash: text("pin_hash"),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("users_tenant_role").on(t.tenantId, t.role)],
);

export const clients = sqliteTable(
  "clients",
  {
    id: id(),
    tenantId: tenantId(),
    phone: text("phone").notNull(), // E.164, identity = verified phone
    name: text("name"),
    email: text("email"),
    language: text("language").notNull().default("en"),
    phoneVerifiedAt: integer("phone_verified_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("clients_tenant_phone").on(t.tenantId, t.phone)],
);

/** WhatsApp OTPs: login (client pages) and collection (closing a job). */
export const otps = sqliteTable(
  "otps",
  {
    id: id(),
    tenantId: tenantId(),
    phone: text("phone").notNull(),
    purpose: text("purpose", { enum: ["login", "collection"] }).notNull(),
    jobId: text("job_id"),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    usedAt: integer("used_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("otps_phone").on(t.tenantId, t.phone, t.purpose)],
);

// ─── Queue and booking ───────────────────────────────────────────────────────

export const bookings = sqliteTable(
  "bookings",
  {
    id: id(),
    tenantId: tenantId(),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id),
    clientId: text("client_id").references(() => clients.id),
    kind: text("kind", { enum: ["walk_in", "time_slot", "home_visit"] }).notNull(),
    /** WI001 / TS001, reset daily per branch. */
    token: text("token"),
    serviceDate: text("service_date").notNull(), // YYYY-MM-DD, branch local
    slotStart: integer("slot_start", { mode: "timestamp_ms" }),
    slotEnd: integer("slot_end", { mode: "timestamp_ms" }),
    state: text("state", {
      enum: ["booked", "arrived", "called", "serving", "done", "no_show", "cancelled"],
    })
      .notNull()
      .default("booked"),
    /** Opaque token in links and in the QR code the advisor scans. */
    publicToken: text("public_token").notNull(),
    brandId: text("brand_id").references(() => brands.id),
    productTypeId: text("product_type_id").references(() => productTypes.id),
    /** The client's own item, picked from their registered items when booking. */
    deviceId: text("device_id"),
    notes: text("notes"),
    /** Home visit request fields (address, preferred date, warranty y/n). */
    homeVisit: json<{ address: string; preferredDate?: string; underWarranty?: boolean }>("home_visit"),
    arrivedAt: integer("arrived_at", { mode: "timestamp_ms" }),
    calledAt: integer("called_at", { mode: "timestamp_ms" }),
    calledBy: text("called_by").references(() => users.id),
    /** Arrival check-ins sent on WhatsApp (5 min before the slot, then at the slot). */
    arrivalPings: integer("arrival_pings").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("bookings_public_token").on(t.publicToken),
    index("bookings_queue").on(t.branchId, t.serviceDate, t.state),
  ],
);

// ─── Jobs ────────────────────────────────────────────────────────────────────

export const devices = sqliteTable("devices", {
  id: id(),
  tenantId: tenantId(),
  clientId: text("client_id")
    .notNull()
    .references(() => clients.id),
  brandId: text("brand_id")
    .notNull()
    .references(() => brands.id),
  productTypeId: text("product_type_id").references(() => productTypes.id),
  model: text("model"),
  serial: text("serial"),
  purchaseDate: text("purchase_date"),
  /** Warranty length for this item (from the invoice; the brand default when not given). */
  warrantyMonths: integer("warranty_months"),
  invoiceFileKey: text("invoice_file_key"),
  invoiceNumber: text("invoice_number"),
  /** Set when the sales counter registers the purchase (the item then shows in the client's booking). */
  registeredAt: integer("registered_at", { mode: "timestamp_ms" }),
  registeredBy: text("registered_by"),
  createdAt: createdAt(),
});

export const jobs = sqliteTable(
  "jobs",
  {
    id: id(),
    tenantId: tenantId(),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id),
    /** Human number, e.g. JOB-1042. */
    number: text("number").notNull(),
    clientId: text("client_id")
      .notNull()
      .references(() => clients.id),
    deviceId: text("device_id").references(() => devices.id),
    bookingId: text("booking_id").references(() => bookings.id),
    status: text("status", { enum: STATUS_CODES }).notNull().default("checked_in"),
    triagePath: text("triage_path", { enum: ["A", "B", "C"] }),
    underWarranty: integer("under_warranty", { mode: "boolean" }),
    faultCovered: integer("fault_covered", { mode: "boolean" }),
    quickFix: integer("quick_fix", { mode: "boolean" }),
    reportedProblem: text("reported_problem"),
    accessories: json<string[]>("accessories"),
    condition: text("condition"),
    checkInSignatureKey: text("check_in_signature_key"),
    advisorId: text("advisor_id").references(() => users.id),
    technicianId: text("technician_id").references(() => users.id),
    supervisorId: text("supervisor_id").references(() => users.id),
    /** Opaque token used in client links (tracking, quote, pay, feedback). */
    publicToken: text("public_token").notNull(),
    /** Technician's inspection findings; set when sent to the line manager. */
    findings: text("findings"),
    findingsAt: integer("findings_at", { mode: "timestamp_ms" }),
    holdReason: text("hold_reason"),
    expectedPartsDate: text("expected_parts_date"),
    readyAt: integer("ready_at", { mode: "timestamp_ms" }),
    collectedAt: integer("collected_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [
    uniqueIndex("jobs_tenant_number").on(t.tenantId, t.number),
    uniqueIndex("jobs_public_token").on(t.publicToken),
    index("jobs_board").on(t.branchId, t.status),
  ],
);

/** RFID / NFC NTAG tags. A tag is paired with one open job at a time. */
export const tags = sqliteTable("tags", {
  uid: text("uid").primaryKey(), // normalised hex UID
  tenantId: tenantId(),
  jobId: text("job_id").references(() => jobs.id),
  pairedAt: integer("paired_at", { mode: "timestamp_ms" }),
  pairedBy: text("paired_by").references(() => users.id),
  state: text("state", { enum: ["free", "paired", "lost", "retired"] })
    .notNull()
    .default("free"),
});

/** The job timeline. Drives WhatsApp messages and the client tracking page. */
export const jobEvents = sqliteTable(
  "job_events",
  {
    id: id(),
    jobId: text("job_id")
      .notNull()
      .references(() => jobs.id),
    type: text("type", {
      enum: ["status", "note", "photo", "escalation", "tag", "message", "approval", "payment", "system"],
    }).notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status"),
    actorType: text("actor_type", { enum: ["staff", "client", "brand", "system"] }).notNull(),
    actorId: text("actor_id"),
    note: text("note"),
    fileKeys: json<string[]>("file_keys"),
    clientVisible: integer("client_visible", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("job_events_job").on(t.jobId, t.createdAt)],
);

export const escalations = sqliteTable("escalations", {
  id: id(),
  jobId: text("job_id")
    .notNull()
    .references(() => jobs.id),
  raisedBy: text("raised_by").references(() => users.id),
  reason: text("reason", { enum: ["needs_approval", "needs_part", "unsure_diagnosis", "not_repairable", "other"] }).notNull(),
  note: text("note"),
  level: text("level", { enum: ["supervisor", "brand"] })
    .notNull()
    .default("supervisor"),
  state: text("state", { enum: ["open", "resolved", "forwarded"] })
    .notNull()
    .default("open"),
  resolvedBy: text("resolved_by").references(() => users.id),
  resolvedAt: integer("resolved_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

// ─── Warranty, quotes, payments ──────────────────────────────────────────────

export const claims = sqliteTable(
  "claims",
  {
    id: id(),
    jobId: text("job_id")
      .notNull()
      .references(() => jobs.id),
    brandId: text("brand_id")
      .notNull()
      .references(() => brands.id),
    sentBy: text("sent_by").references(() => users.id),
    findings: text("findings"),
    fileKeys: json<string[]>("file_keys"),
    state: text("state", { enum: ["sent", "needs_info", "approved", "rejected"] })
      .notNull()
      .default("sent"),
    reason: text("reason"),
    decidedBy: text("decided_by").references(() => users.id),
    decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
    slaDueAt: integer("sla_due_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("claims_brand_state").on(t.brandId, t.state)],
);

export const quotes = sqliteTable("quotes", {
  id: id(),
  jobId: text("job_id")
    .notNull()
    .references(() => jobs.id),
  currency: text("currency").notNull().default("AED"),
  state: text("state", {
    enum: ["draft", "pending_approval", "sent", "approved", "partially_approved", "declined", "expired"],
  })
    .notNull()
    .default("draft"),
  rejectionReason: text("rejection_reason"),
  /** Who built it (technician or line manager) and the accepted total after the client answered. */
  createdBy: text("created_by").references(() => users.id),
  approvedTotal: real("approved_total"),
  approvedBy: text("approved_by").references(() => users.id), // line manager approval before sending
  sentAt: integer("sent_at", { mode: "timestamp_ms" }),
  respondedAt: integer("responded_at", { mode: "timestamp_ms" }),
  signatureKey: text("signature_key"),
  signerIp: text("signer_ip"),
  pdfKey: text("pdf_key"),
  createdAt: createdAt(),
});

export const quoteLines = sqliteTable("quote_lines", {
  id: id(),
  quoteId: text("quote_id")
    .notNull()
    .references(() => quotes.id),
  kind: text("kind", { enum: ["part", "labour", "other"] }).notNull(),
  description: text("description").notNull(),
  /** Later: ERP part number. */
  sku: text("sku"),
  qty: real("qty").notNull().default(1),
  unitPrice: real("unit_price").notNull(),
  accepted: integer("accepted", { mode: "boolean" }),
  position: integer("position").notNull().default(0),
});

export const payments = sqliteTable("payments", {
  id: id(),
  jobId: text("job_id")
    .notNull()
    .references(() => jobs.id),
  quoteId: text("quote_id").references(() => quotes.id),
  amount: real("amount").notNull(),
  currency: text("currency").notNull().default("AED"),
  method: text("method", { enum: ["link", "counter"] }).notNull(),
  /** "fake" in the demo; "network", "telr", "checkout" later. */
  provider: text("provider").notNull().default("fake"),
  providerRef: text("provider_ref"),
  state: text("state", { enum: ["pending", "succeeded", "failed", "refunded"] })
    .notNull()
    .default("pending"),
  receiptKey: text("receipt_key"),
  paidAt: integer("paid_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

// ─── Messaging ───────────────────────────────────────────────────────────────

export const messageTemplates = sqliteTable(
  "message_templates",
  {
    tenantId: tenantId(),
    code: text("code").notNull(), // M01..M24
    language: text("language").notNull().default("en"),
    trigger: text("trigger").notNull(),
    body: text("body").notNull(), // {placeholders}
    /** Template name + button label once on the official WhatsApp Business API. */
    wabaTemplate: text("waba_template"),
    wabaButton: text("waba_button"),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.code, t.language] })],
);

/** Outbox + inbox in one table. The channel adapter (Beeper bridge now, WABA later) drains the outbox. */
export const messages = sqliteTable(
  "messages",
  {
    id: id(),
    tenantId: tenantId(),
    clientId: text("client_id").references(() => clients.id),
    jobId: text("job_id").references(() => jobs.id),
    phone: text("phone").notNull(),
    direction: text("direction", { enum: ["out", "in"] }).notNull(),
    templateCode: text("template_code"),
    body: text("body").notNull(),
    mediaKey: text("media_key"),
    channel: text("channel", { enum: ["beeper", "waba", "manual"] })
      .notNull()
      .default("beeper"),
    state: text("state", { enum: ["queued", "sending", "sent", "delivered", "read", "failed", "received", "cancelled"] })
      .notNull()
      .default("queued"),
    externalId: text("external_id"),
    sentBy: text("sent_by").references(() => users.id), // manual replies from the shared inbox
    assignedTo: text("assigned_to").references(() => users.id),
    error: text("error"),
    /** Send no earlier than this (reminders, delayed feedback). */
    notBefore: integer("not_before", { mode: "timestamp_ms" }),
    /** When the bridge took it; a message stuck in "sending" is handed out again after a few minutes. */
    sendingAt: integer("sending_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("messages_outbox").on(t.direction, t.state, t.notBefore), index("messages_phone").on(t.tenantId, t.phone)],
);

// ─── SLA and feedback ────────────────────────────────────────────────────────

export const slaRules = sqliteTable(
  "sla_rules",
  {
    tenantId: tenantId(),
    /** Waiting state, e.g. "token_called", "inspection_start", "brand_decision". */
    waitingOn: text("waiting_on").notNull(),
    ownerRole: text("owner_role").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    workingHoursOnly: integer("working_hours_only", { mode: "boolean" }).notNull().default(true),
    reminderPct: integer("reminder_pct").notNull().default(75),
    escalateToRole: text("escalate_to_role"),
    /** Demo override so timers fire on stage. */
    demoMinutes: integer("demo_minutes"),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.waitingOn] })],
);

/** Running timers; the cron tick fires reminders and escalations. */
export const slaTimers = sqliteTable(
  "sla_timers",
  {
    id: id(),
    tenantId: tenantId(),
    waitingOn: text("waiting_on").notNull(),
    jobId: text("job_id").references(() => jobs.id),
    bookingId: text("booking_id").references(() => bookings.id),
    claimId: text("claim_id").references(() => claims.id),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    remindAt: integer("remind_at", { mode: "timestamp_ms" }).notNull(),
    dueAt: integer("due_at", { mode: "timestamp_ms" }).notNull(),
    remindedAt: integer("reminded_at", { mode: "timestamp_ms" }),
    escalatedAt: integer("escalated_at", { mode: "timestamp_ms" }),
    stoppedAt: integer("stopped_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("sla_timers_open").on(t.stoppedAt, t.remindAt)],
);

/** In-app notifications for staff (reminders, escalations, new claims). */
export const notifications = sqliteTable(
  "notifications",
  {
    id: id(),
    tenantId: tenantId(),
    userId: text("user_id").references(() => users.id),
    role: text("role"),
    jobId: text("job_id").references(() => jobs.id),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    readAt: integer("read_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user").on(t.userId, t.readAt)],
);

export const feedback = sqliteTable("feedback", {
  id: id(),
  jobId: text("job_id")
    .notNull()
    .references(() => jobs.id),
  stars: integer("stars").notNull(),
  tags: json<string[]>("tags"),
  comment: text("comment"),
  createdAt: createdAt(),
});

/** Uploaded files in R2 (photos, invoices, signatures, PDFs). */
export const files = sqliteTable("files", {
  key: text("key").primaryKey(),
  tenantId: tenantId(),
  jobId: text("job_id").references(() => jobs.id),
  kind: text("kind", { enum: ["photo", "invoice", "signature", "quote_pdf", "receipt_pdf", "qr", "other"] }).notNull(),
  contentType: text("content_type").notNull(),
  size: integer("size"),
  uploadedBy: text("uploaded_by"),
  createdAt: createdAt(),
});

/** Daily counters for WI/TS tokens and JOB numbers. */
export const counters = sqliteTable(
  "counters",
  {
    tenantId: tenantId(),
    scope: text("scope").notNull(), // e.g. "WI:ALQ:2026-12-15", "JOB"
    value: integer("value").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.scope] })],
);
