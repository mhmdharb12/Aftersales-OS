import type { CapacitorConfig } from "@capacitor/cli";

// The Android apps are thin native shells: they load the deployed web app (same screens as the browser)
// and expose native plugins (NFC via @capgo/capacitor-nfc, camera) to it through window.Capacitor.
// Build twice, once per gradle flavor (see .github/workflows/android.yml):
//   APP_KIND=phone  -> staff phone app, opens the staff sign-in.
//   APP_KIND=tablet -> kiosk tablet app, opens /device, where each tablet is set once to
//                      front desk, client kiosk, queue display or workshop.
// STAFF_APP_URL is any URL on the deployed site, e.g. https://aftersales-os.<subdomain>.workers.dev/staff/login
const site = new URL(process.env.STAFF_APP_URL || "https://aftersales-os.example.workers.dev").origin;
const kind = process.env.APP_KIND === "tablet" ? "tablet" : "phone";
const url = kind === "tablet" ? `${site}/device` : `${site}/staff/login`;

const config: CapacitorConfig = {
  appId: "com.almostimpossible.aftersales.staff",
  appName: kind === "tablet" ? "Jashanmal Service Tablet" : "Jashanmal Service Staff",
  webDir: "www", // offline fallback page only
  // The web app reads this to know it runs in the phone or tablet app (e.g. "Switch screen" on tablets)
  // and which build it is, to offer one-tap updates (build number = the workflow run, also the versionCode).
  appendUserAgent: `JashanmalApp/${kind} JashanmalBuild/${process.env.GITHUB_RUN_NUMBER || "0"}`,
  server: {
    url,
    cleartext: false,
    allowNavigation: [new URL(site).host],
  },
  android: { allowMixedContent: false },
  plugins: {
    // Phone: pass status/navigation bar sizes to the page as --safe-area-inset-* so headers never sit under them.
    // Tablet: full screen with the bars hidden (MainActivity), so no insets are reserved.
    SystemBars: kind === "tablet" ? { insetsHandling: "disable", hidden: true } : { insetsHandling: "css", initialViewportFitValueHint: "cover" },
  },
};

export default config;
