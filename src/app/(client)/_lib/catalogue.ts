import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { brands, productTypes } from "@/lib/db/schema";
import { bookableDates } from "@/lib/queue";
import { atLocal, fmtDay, localDate } from "@/lib/time";
import type { BrandOpt } from "./Intake";

export async function catalogue(tenantId: string): Promise<BrandOpt[]> {
  const d = db();
  const bs = await d.query.brands.findMany({ where: eq(brands.tenantId, tenantId), orderBy: asc(brands.name) });
  const ps = bs.length ? await d.query.productTypes.findMany({ where: inArray(productTypes.brandId, bs.map((b) => b.id)) }) : [];
  return bs.map((b) => ({ id: b.id, name: b.name, warrantyMonths: b.warrantyMonths, products: ps.filter((p) => p.brandId === b.id).map((p) => ({ id: p.id, name: p.name, homeVisit: p.homeVisit })) }));
}

export function dateOptions() {
  const today = localDate();
  return bookableDates(7).map((v) => ({ value: v, label: v === today ? "Today" : fmtDay(atLocal(v, "12:00")) }));
}
