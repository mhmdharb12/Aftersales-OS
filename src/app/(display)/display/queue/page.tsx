import { DisplayShell } from "@/components/shell/DisplayShell";
import { LiveRefresh } from "@/components/live/LiveRefresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Now serving" };

export default function Page() {
  return (
    <DisplayShell tone="dark">
      <LiveRefresh />
      <h1 className="text-4xl font-semibold">Now serving</h1>
      <p className="mt-4 opacity-80">TV / tablet queue display: now serving, next tokens (time slots first), estimated wait.</p>
    </DisplayShell>
  );
}
