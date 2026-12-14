import "server-only";
import { headers } from "next/headers";
import { env } from "./db";

/** Absolute base URL for links in WhatsApp messages and QR codes. */
export async function appUrl(): Promise<string> {
  const configured = env().APP_URL;
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    // Prefer the host the person is actually using (local dev, preview URLs), except the cron's internal host.
    if (host && host !== "internal") return `${h.get("x-forwarded-proto") ?? "https"}://${host}`;
  } catch {
    /* no request (cron) */
  }
  return (configured || "http://localhost:3000").replace(/\/$/, "");
}

export const paths = {
  queue: (t: string) => `/q/${t}`,
  track: (t: string) => `/t/${t}`,
  quote: (t: string) => `/quote/${t}`,
  pay: (t: string) => `/pay/${t}`,
  receipt: (t: string) => `/doc/receipt/${t}`,
  quotePdf: (t: string) => `/doc/quote/${t}`,
  feedback: (t: string) => `/feedback/${t}`,
};

/** Which client page each template's {link} opens. */
export const TEMPLATE_LINK: Record<string, keyof typeof paths> = {
  M08: "quote",
  M09: "quote",
  M10: "quote",
  M11: "pay",
  M20: "receipt",
  M23: "feedback",
};
