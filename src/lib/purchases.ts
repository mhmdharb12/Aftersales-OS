import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { brands, devices, productTypes } from "./db/schema";
import { localDate } from "./time";

/** Last day of cover: purchase date plus the warranty length. */
export function warrantyUntil(purchaseDate: string | null, months: number | null): string | null {
  if (!purchaseDate || !months) return null;
  const d = new Date(`${purchaseDate}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

export type OwnedItem = {
  id: string; brandId: string; brandName: string; productTypeId: string | null; productName: string | null;
  model: string | null; serial: string | null; purchaseDate: string | null; warrantyMonths: number | null;
  until: string | null; inWarranty: boolean | null; registered: boolean; invoiceNumber: string | null; invoiceFileKey: string | null;
};

/** The client's items: purchases registered at the sales counter first, then items serviced before (one per serial/model). */
export async function ownedItems(tenantId: string, clientId: string): Promise<OwnedItem[]> {
  const d = db();
  const ds = await d.query.devices.findMany({ where: and(eq(devices.tenantId, tenantId), eq(devices.clientId, clientId)), orderBy: desc(devices.createdAt) });
  if (!ds.length) return [];
  const bs = await d.query.brands.findMany({ where: inArray(brands.id, [...new Set(ds.map((x) => x.brandId))]) });
  const ptIds = [...new Set(ds.map((x) => x.productTypeId).filter(Boolean))] as string[];
  const ps = ptIds.length ? await d.query.productTypes.findMany({ where: inArray(productTypes.id, ptIds) }) : [];
  const today = localDate();
  const seen = new Set<string>();
  const items: OwnedItem[] = [];
  for (const x of [...ds].sort((a, b) => Number(!!b.registeredAt) - Number(!!a.registeredAt))) {
    const key = `${x.brandId}|${(x.serial || x.model || x.productTypeId || x.id).toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const b = bs.find((y) => y.id === x.brandId);
    const months = x.warrantyMonths ?? (x.purchaseDate ? b?.warrantyMonths ?? null : null);
    const until = warrantyUntil(x.purchaseDate, months);
    items.push({
      id: x.id, brandId: x.brandId, brandName: b?.name ?? "", productTypeId: x.productTypeId, productName: ps.find((p) => p.id === x.productTypeId)?.name ?? null,
      model: x.model, serial: x.serial, purchaseDate: x.purchaseDate, warrantyMonths: months, until, inWarranty: until ? until >= today : null,
      registered: !!x.registeredAt, invoiceNumber: x.invoiceNumber, invoiceFileKey: x.invoiceFileKey,
    });
  }
  return items;
}
