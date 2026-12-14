import "server-only";
import QRCode from "qrcode";

/** Inline SVG QR code (no image files, works offline on the token page). */
export function qrSvg(text: string, opts: { dark?: string; light?: string } = {}) {
  return QRCode.toString(text, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: opts.dark ?? "#141414", light: opts.light ?? "#ffffff" } });
}
