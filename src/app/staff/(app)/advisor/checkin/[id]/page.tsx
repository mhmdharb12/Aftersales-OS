import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { bookings, clients, devices } from "@/lib/db/schema";
import { catalogue } from "@/app/(client)/_lib/catalogue";
import { CheckInForm } from "./CheckInForm";

export const metadata = { title: "Check-in" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  // Check-in is the front desk's step; other roles only view the front desk screens.
  const s = await requireStaff(["advisor", "admin"]);
  const { id } = await params;
  const d = db();
  const booking = id === "new" ? null : await d.query.bookings.findFirst({ where: and(eq(bookings.id, id), eq(bookings.tenantId, s.tenantId)) });
  if (id !== "new" && !booking) notFound();
  const client = booking?.clientId ? await d.query.clients.findFirst({ where: eq(clients.id, booking.clientId) }) : null;
  // The client picked one of their own items when booking: its details and warranty come with it.
  const dv = booking?.deviceId && client ? await d.query.devices.findFirst({ where: and(eq(devices.id, booking.deviceId), eq(devices.clientId, client.id)) }) : null;
  return (
    <CheckInForm
      brands={await catalogue(s.tenantId)}
      booking={booking ? { id: booking.id, token: booking.token, brandId: booking.brandId, productTypeId: booking.productTypeId, notes: booking.notes } : null}
      device={dv ? {
        id: dv.id, brandId: dv.brandId, productTypeId: dv.productTypeId, model: dv.model ?? "", serial: dv.serial ?? "", purchaseDate: dv.purchaseDate ?? "",
        warrantyMonths: dv.warrantyMonths, invoiceNumber: dv.invoiceNumber, invoiceFileKey: dv.invoiceFileKey, registered: !!dv.registeredAt,
      } : null}
      client={client ? { id: client.id, name: client.name ?? "", phone: client.phone, email: client.email ?? "" } : null}
    />
  );
}
