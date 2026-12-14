import { requireClient } from "@/lib/auth/session";
import { ScreenPlaceholder } from "@/components/shell/ScreenPlaceholder";

export const metadata = { title: "Your repair quote" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await requireClient(`/quote/${token}`);
  return <ScreenPlaceholder title="Your repair quote" purpose="Line items with a checkbox each, live total, brand rejection reason, signature pad, approve selected / decline all." scenes="11" />;
}
