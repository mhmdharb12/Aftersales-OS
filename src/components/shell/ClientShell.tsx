import { PhoneTopBar } from "@/components/ui/Shell";

/** Mobile-first client page frame (opened from WhatsApp links). */
export function ClientShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-surface" style={{ ["--foot-bg" as string]: "var(--surface)" }}>
      <div className="safe-top bg-surface"><PhoneTopBar /></div>
      <main className="flex flex-1 flex-col gap-4 px-5 py-6">{children}</main>
    </div>
  );
}
