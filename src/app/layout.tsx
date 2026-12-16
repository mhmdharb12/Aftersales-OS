import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic, Inter, Montserrat } from "next/font/google";
import "./globals.css";
import { SoundUnlock } from "@/components/feedback/Cues";
import { AppUpdate } from "@/components/device/AppUpdate";

// Jashanmal's brand face is Gotham (paid); Montserrat stands in for headings, Inter for dense UI text.
const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const display = Montserrat({ subsets: ["latin"], variable: "--font-heading", display: "swap" });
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

// maximumScale 1 stops phones zooming into a field on focus (which then left the page scrolling sideways).
export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 1, viewportFit: "cover", themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // English only for the demo. Arabic: resolve locale per client/staff, set lang="ar" dir="rtl".
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning className={`${sans.variable} ${display.variable} ${arabic.variable}`}>
      <head>
        {/* Before first paint: mark the full-screen tablet app so no status-bar space is reserved. */}
        <script dangerouslySetInnerHTML={{ __html: `if(navigator.userAgent.indexOf("JashanmalApp/tablet")>-1)document.documentElement.classList.add("app-tablet")` }} />
      </head>
      <body className="aos min-h-dvh font-sans antialiased"><SoundUnlock /><AppUpdate />{children}</body>
    </html>
  );
}
