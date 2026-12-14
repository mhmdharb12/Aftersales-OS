import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

export { schema };

export function env(): CloudflareEnv {
  return getCloudflareContext().env;
}

/** Drizzle client bound to this request's D1 database. */
export function db() {
  return drizzle(env().DB, { schema });
}
export type DB = ReturnType<typeof db>;

/** Tenant for this request. One tenant in the demo; later resolved from the host name. */
export function currentTenantId(): string {
  return env().DEFAULT_TENANT || "jashanmal";
}
