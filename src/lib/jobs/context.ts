import "server-only";
import { and, eq, or } from "drizzle-orm";
import { db } from "../db";
import { branches, brands, clients, devices, jobs, productTypes, tags, tenants } from "../db/schema";

/** A job with everything screens and messages need about it. */
export async function loadJob(where: { id?: string; publicToken?: string; tenantId?: string }) {
  const d = db();
  const cond = where.publicToken
    ? eq(jobs.publicToken, where.publicToken)
    : where.id
      ? or(eq(jobs.id, where.id), eq(jobs.number, where.id.toUpperCase()))!
      : undefined;
  if (!cond) return null;
  const job = await d.query.jobs.findFirst({ where: where.tenantId ? and(cond, eq(jobs.tenantId, where.tenantId)) : cond });
  if (!job) return null;
  const [client, device, branch, tenant, tag] = await Promise.all([
    d.query.clients.findFirst({ where: eq(clients.id, job.clientId) }),
    job.deviceId ? d.query.devices.findFirst({ where: eq(devices.id, job.deviceId) }) : undefined,
    d.query.branches.findFirst({ where: eq(branches.id, job.branchId) }),
    d.query.tenants.findFirst({ where: eq(tenants.id, job.tenantId) }),
    d.query.tags.findFirst({ where: and(eq(tags.jobId, job.id), eq(tags.state, "paired")) }),
  ]);
  const [brand, product] = await Promise.all([
    device ? d.query.brands.findFirst({ where: eq(brands.id, device.brandId) }) : undefined,
    device?.productTypeId ? d.query.productTypes.findFirst({ where: eq(productTypes.id, device.productTypeId) }) : undefined,
  ]);
  return { job, client: client!, device, brand, product, branch: branch!, tenant: tenant!, tag };
}
export type JobContext = NonNullable<Awaited<ReturnType<typeof loadJob>>>;

/** "Delsey Paris Cabin trolley (hard-shell)" → short product label used in messages. */
export function productLabel(ctx: Pick<JobContext, "brand" | "product" | "device">) {
  // "Delsey Paris Chatelet Air 2.0", or "Eastpak backpack" when there is no model.
  const item = ctx.device?.model || ctx.product?.name?.toLowerCase() || "item";
  return `${ctx.brand?.name ?? ""} ${item}`.trim();
}

export function hoursLabel(hours: Record<string, [string, string] | null> | null | undefined) {
  const h = hours?.mon;
  return h ? `${h[0]} to ${h[1]} daily` : "see our website";
}
