import { ScreenPlaceholder } from "@/components/shell/ScreenPlaceholder";

export const metadata = { title: "Your queue token" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  await params;
  return <ScreenPlaceholder title="Your queue token" purpose="Full-screen QR code of the WI/TS token for the advisor to scan, people ahead and estimated wait." scenes="2, 3" />;
}
