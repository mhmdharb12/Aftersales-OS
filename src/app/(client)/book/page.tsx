import { currentTenantId } from "@/lib/db";
import { Intake } from "../_lib/Intake";
import { catalogue, dateOptions } from "../_lib/catalogue";

export const metadata = { title: "Book a visit" };

export default async function Page({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const mode = type === "home" ? "home" : type === "walkin" ? "walkin" : "book";
  return <Intake mode={mode} brands={await catalogue(currentTenantId())} dates={dateOptions()} />;
}
