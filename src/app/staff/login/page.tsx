import { and, asc, eq } from "drizzle-orm";
import { currentTenantId, db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { STAFF_ROLES } from "@/lib/domain/roles";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Staff sign in" };

export default async function StaffLoginPage() {
  const list = await db().query.users.findMany({
    where: and(eq(users.tenantId, currentTenantId()), eq(users.active, true)),
    orderBy: [asc(users.role), asc(users.name)],
  });
  const opts = list.map((u) => ({
    id: u.id,
    name: u.name,
    roleLabel: STAFF_ROLES.find((r) => r.code === u.role)?.label ?? u.role,
  }));
  return (
    <main className="mx-auto max-w-sm p-6">
      <h1 className="mb-6 text-2xl font-semibold">Staff sign in</h1>
      <LoginForm users={opts} />
    </main>
  );
}
