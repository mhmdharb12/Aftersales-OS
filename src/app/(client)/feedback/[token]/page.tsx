import { requireClient } from "@/lib/auth/session";
import { ScreenPlaceholder } from "@/components/shell/ScreenPlaceholder";

export const metadata = { title: "Rate your service" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await requireClient(`/feedback/${token}`);
  return <ScreenPlaceholder title="Rate your service" purpose="1-5 stars, quick tags, comment." scenes="16" />;
}
