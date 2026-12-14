import type { CapacitorConfig } from "@capacitor/cli";

// The staff APK is a thin native shell: it loads the deployed web app (same screens as the browser)
// and exposes native plugins (NFC via @capgo/capacitor-nfc, camera) to it through window.Capacitor.
// Set STAFF_APP_URL when building, e.g. https://aftersales-os.<subdomain>.workers.dev/staff/login
const url = process.env.STAFF_APP_URL || "https://aftersales-os.example.workers.dev/staff/login";

const config: CapacitorConfig = {
  appId: "com.almostimpossible.aftersales.staff",
  appName: "Jashanmal Service Staff",
  webDir: "www", // offline fallback page only
  server: {
    url,
    cleartext: false,
    allowNavigation: [new URL(url).host],
  },
  android: { allowMixedContent: false },
};

export default config;
