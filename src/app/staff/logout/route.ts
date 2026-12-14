import { endStaffSession } from "@/lib/auth/session";

export async function POST(req: Request) {
  await endStaffSession();
  return Response.redirect(new URL("/staff/login", req.url), 303);
}
