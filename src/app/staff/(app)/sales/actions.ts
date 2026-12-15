"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/session";
import { normalisePhone } from "@/lib/auth/otp";
import { db } from "@/lib/db";
import { brands, devices, productTypes } from "@/lib/db/schema";
import { ACTS } from "@/lib/domain/roles";
import { upsertClient } from "@/lib/queue";
import { enqueueMessage } from "@/lib/messaging/outbox";
import { appUrl } from "@/lib/links";
import { ownedItems, warrantyUntil } from "@/lib/purchases";
import { localDate } from "@/lib/time";

const SALES = [...ACTS.sales];
const fmt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Items already on file for this number, so the counter sees repeat customers. */
export async function lookupClient(rawPhone: string) {
  const s = await requireStaff(SALES);
  const phone = normalisePhone(rawPhone);
  if (!phone) return null;
  const c = await db().query.clients.findFirst({ where: (c, { and, eq }) => and(eq(c.tenantId, s.tenantId), eq(c.phone, phone)) });
  if (!c) return { phone, name: "", items: [] };
  return { phone, name: c.name ?? "", items: (await ownedItems(s.tenantId, c.id)).map((i) => ({ id: i.id, label: `${i.brandName} ${i.model || i.productName || ""}`.trim(), until: i.until, inWarranty: i.inWarranty })) };
}

export async function registerPurchase(input: {
  phone: string; name: string; brandId: string; productTypeId?: string; model?: string; serial: string;
  invoiceNumber: string; purchaseDate: string; warrantyYears: number; invoiceKeys: string[];
}): Promise<{ ok: true; until: string } | { ok: false; error: string }> {
  const s = await requireStaff(SALES);
  const phone = normalisePhone(input.phone);
  if (!phone) return { ok: false, error: "Enter the client's mobile number, e.g. 050 123 4567." };
  if (!input.name.trim()) return { ok: false, error: "Enter the client's name." };
  if (!input.brandId) return { ok: false, error: "Choose the brand." };
  if (!input.serial.trim()) return { ok: false, error: "Enter the serial number from the item." };
  if (!input.invoiceNumber.trim()) return { ok: false, error: "Enter the invoice number." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.purchaseDate) || input.purchaseDate > localDate()) return { ok: false, error: "Enter the invoice date (today or earlier)." };
  const d = db();
  const brand = await d.query.brands.findFirst({ where: and(eq(brands.id, input.brandId), eq(brands.tenantId, s.tenantId)) });
  if (!brand) return { ok: false, error: "Choose the brand." };
  const serial = input.serial.trim().toUpperCase();
  const dup = await d.query.devices.findFirst({ where: and(eq(devices.tenantId, s.tenantId), eq(devices.brandId, brand.id), eq(devices.serial, serial)) });
  if (dup?.registeredAt) return { ok: false, error: `Serial ${serial} is already registered.` };

  const client = await upsertClient(s.tenantId, phone, input.name.trim());
  const months = Math.max(1, Math.round(input.warrantyYears)) * 12;
  await d.insert(devices).values({
    tenantId: s.tenantId, clientId: client.id, brandId: brand.id, productTypeId: input.productTypeId || null,
    model: input.model?.trim() || null, serial, purchaseDate: input.purchaseDate, warrantyMonths: months,
    invoiceNumber: input.invoiceNumber.trim(), invoiceFileKey: input.invoiceKeys[0] ?? null,
    registeredAt: new Date(), registeredBy: s.userId,
  });
  const pt = input.productTypeId ? await d.query.productTypes.findFirst({ where: eq(productTypes.id, input.productTypeId) }) : null;
  const until = warrantyUntil(input.purchaseDate, months)!;
  const item = `${brand.name} ${input.model?.trim() || pt?.name?.toLowerCase() || "item"}`;
  await enqueueMessage({
    tenantId: s.tenantId, phone, clientId: client.id,
    body: [
      `🧾 **Purchase registered**`, ``,
      `Thanks ${client.name?.split(" ")[0] ?? ""}! Your **${item}** is now registered with Jashanmal.`, ``,
      `**Warranty:** ${months / 12} ${months === 12 ? "year" : "years"}, until ${fmt(until)}`,
      `**Serial:** ${serial}`, `**Invoice:** ${input.invoiceNumber.trim()}`, ``,
      `Need a repair one day? Book with this number and pick your item, no invoice needed:`, `${await appUrl()}/book`,
    ].join("\n"),
  });
  revalidatePath("/staff/sales");
  return { ok: true, until };
}
