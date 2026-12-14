import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  // Staff APK (Capacitor) loads the deployed site; nothing special needed here.
  images: { unoptimized: true },
  devIndicators: false,
};

export default nextConfig;

// Gives `next dev` access to Cloudflare bindings (D1, R2, vars) through wrangler's local emulation.
initOpenNextCloudflareForDev();
