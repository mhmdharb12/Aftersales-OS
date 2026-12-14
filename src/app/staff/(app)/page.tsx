import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth/session";
import { roleHome } from "@/lib/domain/roles";

export default async function StaffIndex({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const s = await requireStaff();
  if ((await searchParams).denied) {
    return <p className="text-danger">Your role can&apos;t open that screen.</p>;
  }
  redirect(roleHome(s.role));
}
