import "server-only";
import QRCode from "qrcode";

/**
 * The queue token card as a small PNG, drawn pixel by pixel: a navy band with the brand name,
 * the token in large letters, the QR code and the visit time. The earlier card was rendered with
 * an HTML-to-image engine, which ran over the Cloudflare Worker's CPU limit (error 1102) and made
 * the bridge drop the whole WhatsApp message. This takes a few milliseconds.
 */

// 5x7 bitmap font: each glyph is 7 rows, 5 bits per row (MSB = left).
const FONT: Record<string, number[]> = {
  "0": [14, 17, 19, 21, 25, 17, 14], "1": [4, 12, 4, 4, 4, 4, 14], "2": [14, 17, 1, 2, 4, 8, 31], "3": [31, 2, 4, 2, 1, 17, 14],
  "4": [2, 6, 10, 18, 31, 2, 2], "5": [31, 16, 30, 1, 1, 17, 14], "6": [6, 8, 16, 30, 17, 17, 14], "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14], "9": [14, 17, 17, 15, 1, 2, 12],
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [28, 18, 17, 17, 17, 18, 28],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  ":": [0, 12, 12, 0, 12, 12, 0], "-": [0, 0, 0, 31, 0, 0, 0], ".": [0, 0, 0, 0, 0, 12, 12], "/": [1, 1, 2, 4, 8, 16, 16],
  ",": [0, 0, 0, 0, 12, 4, 8], "'": [4, 4, 8, 0, 0, 0, 0], " ": [0, 0, 0, 0, 0, 0, 0],
};

const W = 600, H = 800;
// Palette: 0 white, 1 navy (#001d55), 2 grey text (#6b6a66), 3 light line (#e7e5df), 4 gold (#8a6339)
const PALETTE = [255, 255, 255, 0, 29, 85, 107, 106, 102, 231, 229, 223, 138, 99, 57];

function canvas() {
  const px = new Uint8Array(W * H);
  const rect = (x: number, y: number, w: number, h: number, c: number) => {
    for (let j = Math.max(0, y); j < Math.min(H, y + h); j++) px.fill(c, j * W + Math.max(0, x), j * W + Math.min(W, x + w));
  };
  const textWidth = (s: string, scale: number, gap = 1) => s.length * (5 + gap) * scale - gap * scale;
  /** Draws text centred on the card (letters the font lacks are skipped as spaces). */
  const text = (s: string, y: number, scale: number, c: number, gap = 1) => {
    const t = s.toUpperCase();
    let x = Math.round((W - textWidth(t, scale, gap)) / 2);
    for (const ch of t) {
      const g = FONT[ch] ?? FONT[" "];
      for (let r = 0; r < 7; r++) for (let col = 0; col < 5; col++) if (g[r] & (16 >> col)) rect(x + col * scale, y + r * scale, scale, scale, c);
      x += (5 + gap) * scale;
    }
  };
  return { px, rect, text, textWidth };
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(parts: Uint8Array[]) {
  let c = 0xffffffff;
  for (const p of parts) for (let i = 0; i < p.length; i++) c = CRC[(c ^ p[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length);
  const v = new DataView(out.buffer);
  v.setUint32(0, data.length);
  const t = new TextEncoder().encode(type);
  out.set(t, 4);
  out.set(data, 8);
  v.setUint32(8 + data.length, crc32([t, data]));
  return out;
}
async function zlib(raw: Uint8Array) {
  const stream = new Blob([raw.slice().buffer as ArrayBuffer]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function encodePng(px: Uint8Array) {
  const raw = new Uint8Array((W + 1) * H); // filter byte 0 per row
  for (let y = 0; y < H; y++) raw.set(px.subarray(y * W, (y + 1) * W), y * (W + 1) + 1);
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, W); v.setUint32(4, H); ihdr[8] = 8; ihdr[9] = 3; // 8-bit, palette
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("PLTE", new Uint8Array(PALETTE)), chunk("IDAT", await zlib(raw)), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** The token card: brand band, "Welcome NAME", token, QR (the advisor scans it), when, branch. */
export async function tokenCardPng(o: { brand: string; token: string; qrText: string; first: string; when: string; kindLabel: string; footer: string }) {
  const { px, rect, text } = canvas();
  rect(0, 0, W, 96, 1);
  text(o.brand, 30, 5, 0, 2);
  text(o.first ? `Welcome ${o.first.slice(0, 16)}` : "Welcome", 128, 3, 2);
  text(o.kindLabel, 172, 3, 2);
  text(o.token, 206, 12, 1);
  const qr = QRCode.create(o.qrText, { errorCorrectionLevel: "M" }).modules;
  const scale = Math.floor(270 / qr.size);
  const size = qr.size * scale;
  const qx = Math.round((W - size) / 2), qy = 330;
  const quiet = 3 * scale; // white margin scanners need around a QR code
  rect(qx - quiet - 3, qy - quiet - 3, size + 2 * quiet + 6, size + 2 * quiet + 6, 3);
  rect(qx - quiet, qy - quiet, size + 2 * quiet, size + 2 * quiet, 0);
  for (let r = 0; r < qr.size; r++) for (let c = 0; c < qr.size; c++) if (qr.data[r * qr.size + c]) rect(qx + c * scale, qy + r * scale, scale, scale, 1);
  text(o.when, qy + size + 36, 4, 4);
  text("Show this code at the service desk", qy + size + 86, 2, 2);
  rect(40, H - 54, W - 80, 2, 3);
  text(o.footer, H - 36, 2, 2);
  return encodePng(px);
}
