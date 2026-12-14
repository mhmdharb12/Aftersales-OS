import "server-only";
import { env } from "../db";
import { timingSafeEqual } from "../auth/crypto";

/** The Beeper bridge on the office computer authenticates with `Authorization: Bearer <BRIDGE_TOKEN>`. */
export function bridgeAuthorized(req: Request) {
  const token = env().BRIDGE_TOKEN;
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  return !!token && timingSafeEqual(got, token);
}
