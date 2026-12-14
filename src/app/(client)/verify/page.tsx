import { VerifyForm } from "./VerifyForm";

export const metadata = { title: "Verify your number" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Verify your number</h1>
      <p className="text-sm text-muted">We&apos;ll send a 6-digit code to your WhatsApp. No password needed.</p>
      <VerifyForm next={next ?? "/"} />
    </div>
  );
}
