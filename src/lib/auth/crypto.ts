// Web Crypto helpers that run the same on Workers, Node and in the seed script.
const enc = new TextEncoder();

const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string) => new Uint8Array(hex.match(/.{2}/g)!.map((h) => parseInt(h, 16)));

/** PBKDF2-SHA256 hash for staff PINs. Format: pbkdf2$iterations$saltHex$hashHex */
export async function hashPin(pin: string, iterations = 100_000): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(pin, salt, iterations);
  return `pbkdf2$${iterations}$${toHex(salt.buffer)}$${hash}`;
}

export async function verifyPin(pin: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) return false;
  const [algo, it, saltHex, hashHex] = stored.split("$");
  if (algo !== "pbkdf2") return false;
  const hash = await pbkdf2(pin, fromHex(saltHex), Number(it));
  return timingSafeEqual(hash, hashHex);
}

async function pbkdf2(secret: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    key,
    256,
  );
  return toHex(bits);
}

/** HMAC-SHA256 hex, used to store OTP codes without keeping them in clear. */
export async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  return toHex(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function randomDigits(n: number): string {
  const v = crypto.getRandomValues(new Uint32Array(n));
  return [...v].map((x) => String(x % 10)).join("");
}
