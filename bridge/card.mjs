// Draws the designed queue token card (the original WhatsApp card: logo, Welcome, token, QR, slot)
// here on the office PC. The site only sends the card's text (/api/card/<token>?format=json):
// rendering a designed image on the Cloudflare Worker went over its CPU limit and failed.
// Same engines as the original card (satori + resvg) and the same font, so it looks the same.
import { readFile } from "node:fs/promises";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import QRCode from "qrcode";

const here = (f) => new URL(`./assets/${f}`, import.meta.url);
let assets;
async function load() {
  if (!assets) {
    const [font, logo] = await Promise.all([readFile(here("Geist-Regular.ttf")), readFile(here("jashanmal-stacked.png"))]);
    assets = { font, logo: `data:image/png;base64,${logo.toString("base64")}` };
  }
  return assets;
}

// Tiny element helper so the layout reads like the original JSX.
const h = (type, style, children, props = {}) => ({ type, props: { ...props, style, children } });
const text = (style, value) => h("div", { display: "flex", ...style }, value);

/** Returns a PNG (Buffer) for the card data, or throws. */
export async function renderCard(c) {
  const { font, logo } = await load();
  const qrSvg = await QRCode.toString(c.qrText, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#141414", light: "#ffffff" } });
  const qr = `data:image/svg+xml;base64,${Buffer.from(qrSvg).toString("base64")}`;
  const tree = h("div", { width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", background: "#f4f3ef", padding: 64, fontFamily: "Geist" }, [
    h("div", { display: "flex", flexDirection: "column", alignItems: "center", width: "100%", height: "100%", background: "#ffffff", borderRadius: 48, padding: "64px 72px", boxShadow: "0 8px 40px rgba(0,0,0,0.08)" }, [
      h("img", {}, undefined, { src: logo, width: 136, height: 160 }),
      text({ fontSize: 24, color: "#6b6a66", marginTop: 16, letterSpacing: 4, textTransform: "uppercase" }, "Service Centre"),
      h("div", { display: "flex", width: "100%", height: 2, background: "#e7e5df", marginTop: 32 }),
      text({ fontSize: 40, color: "#474644", marginTop: 32 }, c.first ? `Welcome, ${c.first}` : "Welcome"),
      text({ fontSize: 28, color: "#6b6a66", marginTop: 28, letterSpacing: 4, textTransform: "uppercase" }, c.kindLabel),
      text({ fontSize: 150, fontWeight: 700, color: "#001d55", letterSpacing: 6, lineHeight: 1.1 }, c.token || "—"),
      h("img", { marginTop: 16 }, undefined, { src: qr, width: 360, height: 360 }),
      text({ fontSize: 30, color: "#141414", marginTop: 28, fontWeight: 700 }, c.when),
      text({ fontSize: 26, color: "#6b6a66", marginTop: 12 }, "Show this code at the service desk"),
      h("div", { display: "flex", flexGrow: 1 }),
      text({ fontSize: 26, color: "#6b6a66", textAlign: "center" }, c.footer),
    ]),
  ]);
  const svg = await satori(tree, { width: 1080, height: 1350, fonts: [{ name: "Geist", data: font, weight: 400, style: "normal" }] });
  return new Resvg(svg, { fitTo: { mode: "width", value: 1080 } }).render().asPng();
}

/** For a token card link (…/api/card/<token>), fetches the card's text and draws it. Null for other images. */
export async function cardFromUrl(url) {
  const u = new URL(url);
  if (!/^\/api\/card\/[^/]+$/.test(u.pathname)) return null;
  u.searchParams.set("format", "json");
  const res = await fetch(u);
  if (!res.ok) throw new Error(`card data ${res.status}`);
  return renderCard(await res.json());
}
