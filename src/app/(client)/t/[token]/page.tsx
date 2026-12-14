import { requireClient } from "@/lib/auth/session";
import { ScreenPlaceholder } from "@/components/shell/ScreenPlaceholder";

export const metadata = { title: "Track your repair" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await requireClient(`/t/${token}`);
  return <ScreenPlaceholder title="Track your repair" purpose="Job number, product photo, 7-step progress bar, client-visible timeline, current team, chat on WhatsApp link." scenes="5, 6, 13" />;
}
