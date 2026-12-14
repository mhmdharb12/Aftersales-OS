import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic, Inter, Jost } from "next/font/google";
import "./globals.css";

// Placeholder families; the UI/UX work picks the final ones. Keep the CSS variable names.
const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const display = Jost({ subsets: ["latin"], variable: "--font-jost", display: "swap" });
const arabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Jashanmal Service", template: "%s · Jashanmal Service" },
  description: "After-sales service: booking, repair tracking and collection",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // English only for the demo. Arabic: resolve locale per client/staff, set lang="ar" dir="rtl".
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning className={`${sans.variable} ${display.variable} ${arabic.variable}`}>
      <head>
        {/* Before first paint: mark the full-screen tablet app so no status-bar space is reserved. */}
        <script dangerouslySetInnerHTML={{ __html: `if(navigator.userAgent.indexOf("JashanmalApp/tablet")>-1)document.documentElement.classList.add("app-tablet")` }} />
      </head>
      <body className="aos min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
