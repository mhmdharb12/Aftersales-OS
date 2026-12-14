import "server-only";
import { and, desc, eq, inArray, isNull, notInArray, or } from "drizzle-orm";
import { db } from "../db";
import { brands, clients, devices, jobs, notifications, productTypes, slaTimers } from "../db/schema";
import { clientGroupOf, type StatusCode } from "../domain/statuses";

/** Open jobs with the labels and live SLA timers every board needs. */
export async function boardJobs(tenantId: string, opts: { statuses?: StatusCode[]; includeClosed?: boolean } = {}) {
  const d = db();
  const conds = [eq(jobs.tenantId, tenantId)];
  if (opts.statuses) conds.push(inArray(jobs.status, opts.statuses));
  else if (!opts.includeClosed) conds.push(notInArray(jobs.status, ["collected", "cancelled"]));
  const js = await d.query.jobs.findMany({ where: and(...conds), orderBy: desc(jobs.updatedAt), limit: 200 });
  if (!js.length) return [];
  const [cs, ds, ts] = await Promise.all([
    d.query.clients.findMany({ where: inArray(clients.id, [...new Set(js.map((j) => j.clientId))]) }),
    d.query.devices.findMany({ where: inArray(devices.id, js.map((j) => j.deviceId).filter(Boolean) as string[]) }),
    d.query.slaTimers.findMany({ where: and(inArray(slaTimers.jobId, js.map((j) => j.id)), isNull(slaTimers.stoppedAt)) }),
  ]);
  const [bs, ps] = await Promise.all([
    ds.length ? d.query.brands.findMany({ where: inArray(brands.id, ds.map((x) => x.brandId)) }) : [],
    ds.some((x) => x.productTypeId) ? d.query.productTypes.findMany({ where: inArray(productTypes.id, ds.map((x) => x.productTypeId).filter(Boolean) as string[]) }) : [],
  ]);
  return js.map((j) => {
    const dev = ds.find((x) => x.id === j.deviceId);
    return {
      ...j,
      group: clientGroupOf(j.status),
      clientName: cs.find((c) => c.id === j.clientId)?.name ?? "",
      brandName: bs.find((b) => b.id === dev?.brandId)?.name ?? "",
      productName: ps.find((p) => p.id === dev?.productTypeId)?.name ?? "",
      timers: ts.filter((t) => t.jobId === j.id),
      overdue: ts.some((t) => t.jobId === j.id && t.dueAt.getTime() < Date.now()),
    };
  });
}
export type BoardJob = Awaited<ReturnType<typeof boardJobs>>[number];

/** Unread notifications for a person or their role. */
export async function myNotifications(tenantId: string, userId: string, role: string, limit = 20) {
  return db().query.notifications.findMany({
    where: and(eq(notifications.tenantId, tenantId), or(eq(notifications.userId, userId), eq(notifications.role, role)), isNull(notifications.readAt)),
    orderBy: desc(notifications.createdAt),
    limit,
  });
}
