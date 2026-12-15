import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "../db";
import type { StaffRole } from "../domain/roles";

const STAFF_COOKIE = "aos_staff";
const CLIENT_COOKIE = "aos_client";
const STAFF_TTL_S = 60 * 60 * 12; // one shift
const CLIENT_TTL_S = 60 * 60 * 24 * 365; // a year per phone, so clients rarely need a new code (never on the kiosk)

export interface StaffSession {
  kind: "staff";
  userId: string;
  tenantId: string;
  role: StaffRole;
  name: string;
  branchId: string | null;
  brandId: string | null;
}
export interface ClientSession {
  kind: "client";
  clientId: string;
  tenantId: string;
  phone: string;
}

function secret() {
  const s = env().AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET is missing or too short");
  return new TextEncoder().encode(s);
}

async function sign(payload: object, ttl: number) {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${ttl}s`)
    .sign(secret());
}

async function read<T>(name: string): Promise<T | null> {
  const token = (await cookies()).get(name)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload as T;
  } catch {
    return null;
  }
}

const cookieOpts = (maxAge: number) => ({
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});

export async function startStaffSession(s: Omit<StaffSession, "kind">) {
  (await cookies()).set(STAFF_COOKIE, await sign({ ...s, kind: "staff" }, STAFF_TTL_S), cookieOpts(STAFF_TTL_S));
}
export async function startClientSession(s: Omit<ClientSession, "kind">) {
  (await cookies()).set(CLIENT_COOKIE, await sign({ ...s, kind: "client" }, CLIENT_TTL_S), cookieOpts(CLIENT_TTL_S));
}
export async function endStaffSession() {
  (await cookies()).delete(STAFF_COOKIE);
}

export const getStaff = () => read<StaffSession>(STAFF_COOKIE);
export const getClient = () => read<ClientSession>(CLIENT_COOKIE);

/** Use in staff pages/layouts/actions. Redirects to login when missing or not allowed. */
export async function requireStaff(roles?: readonly StaffRole[]): Promise<StaffSession> {
  const s = await getStaff();
  if (!s) redirect("/staff/login");
  if (roles && !roles.includes(s.role)) redirect("/staff?denied=1");
  return s;
}

/** Use in client pages. Sends the client to OTP verification, then back to `next`. */
export async function requireClient(next: string): Promise<ClientSession> {
  const s = await getClient();
  if (!s) redirect(`/verify?next=${encodeURIComponent(next)}`);
  return s;
}
