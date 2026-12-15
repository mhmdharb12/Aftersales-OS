import { and, desc, eq, gte, isNotNull } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { devices } from "@/lib/db/schema";
import { canAct } from "@/lib/domain/roles";
import { catalogue } from "@/app/(client)/_lib/catalogue";
import { Card, CardHeader } from "@/components/ui";
import { atLocal, fmtWhen, localDate } from "@/lib/time";
import { RegisterForm } from "./RegisterForm";

export const metadata = { title: "Sales counter" };

/** Sales counter: register a new purchase to the client's phone so the warranty follows the item. */
export default async function Page() {
  const s = await requireStaff(["sales", "store_manager", "admin"]);
  const d = db();
  const today = await d.query.devices.findMany({
    where: and(eq(devices.tenantId, s.tenantId), isNotNull(devices.registeredAt), gte(devices.registeredAt, atLocal(localDate(), "00:00"))),
    orderBy: desc(devices.registeredAt), limit: 30,
  });
  const cat = await catalogue(s.tenantId);
  const clientIds = [...new Set(today.map((x) => x.clientId))];
  const cs = clientIds.length ? await d.query.clients.findMany({ where: (c, { inArray }) => inArray(c.id, clientIds) }) : [];
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-5">
      {canAct(s.role, "sales") ? <RegisterForm brands={cat} /> : (
        <p className="inset body-sm"><b>View only.</b> The sales counter registers purchases; you can see today&apos;s list.</p>
      )}
      <Card flush>
        <CardHeader title={`Registered today (${today.length})`} />
        <div className="list">
          {today.length === 0 && <p className="row body-sm muted">No purchases registered yet today.</p>}
          {today.map((x) => {
            const b = cat.find((y) => y.id === x.brandId);
            const c = cs.find((y) => y.id === x.clientId);
            return (
              <div key={x.id} className="row flex-col" style={{ alignItems: "stretch", gap: 2 }}>
                <span className="flex flex-wrap items-baseline justify-between gap-2">
                  <b className="body-sm" style={{ overflowWrap: "anywhere" }}>{b?.name} {x.model || b?.products.find((p) => p.id === x.productTypeId)?.name}</b>
                  <span className="tl-time">{fmtWhen(x.registeredAt!)}</span>
                </span>
                <span className="body-sm muted" style={{ overflowWrap: "anywhere" }}>{c?.name ?? c?.phone} · <span className="num">{x.serial}</span> · invoice {x.invoiceNumber}</span>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
