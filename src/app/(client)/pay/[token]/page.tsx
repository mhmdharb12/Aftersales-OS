import { requireClient } from "@/lib/auth/session";
import { ScreenPlaceholder } from "@/components/shell/ScreenPlaceholder";

export const metadata = { title: "Pay for your repair" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await requireClient(`/pay/${token}`);
  return <ScreenPlaceholder title="Pay for your repair" purpose="Fake payment page: amount, card form that always succeeds, receipt." scenes="12" />;
}
