import { and, asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { currentTenantId, db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { getStaff } from "@/lib/auth/session";
import { STAFF_ROLES, roleHome } from "@/lib/domain/roles";
import { Wordmark } from "@/components/ui/Shell";
import { HoldToExit } from "@/components/device/HoldToExit";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Staff sign in" };

/** Canvas S0: "Who's working?" cards + PIN. The phone app opens here, so a signed-in person goes straight in. */
export default async function StaffLoginPage() {
  const me = await getStaff();
  if (me) redirect(roleHome(me.role));
  const list = await db().query.users.findMany({
    where: and(eq(users.tenantId, currentTenantId()), eq(users.active, true)),
    orderBy: [asc(users.role), asc(users.name)],
  });
  const order = STAFF_ROLES.map((r) => r.code as string);
  const opts = list
    .sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role))
    .map((u) => ({ id: u.id, name: u.name.replace(/\s*\(.*\)$/, ""), roleLabel: STAFF_ROLES.find((r) => r.code === u.role)?.label ?? u.role }));
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col gap-5 px-5 pb-6" style={{ paddingTop: "calc(24px + var(--sa-top))" }}>
      <span><HoldToExit><Wordmark sub="Aftersales OS · Staff" height={18} /></HoldToExit></span>
      <LoginForm users={opts} />
    </main>
  );
}
