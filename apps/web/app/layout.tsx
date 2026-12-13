import { ServiceWorker } from "../components/service-worker";
import { THEME_BOOT_SCRIPT } from "../lib/theme-boot";
import "@repo/ui/styles.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { DM_Serif_Display, Figtree, Funnel_Display } from "next/font/google";
import { preload } from "react-dom";
import { QueryProvider } from "../components/query-provider";
import { SmoothScroll } from "../components/smooth-scroll";
import { jsonLd, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "../lib/site";

// All three are SIL OFL 1.1 (DESIGN.md §4).
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });
const funnel = Funnel_Display({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-funnel",
  display: "swap",
});
const dmSerif = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-dm-serif",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Kata · Concert, theatre and sports tickets", template: "%s · Kata" },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_IN", url: "/" },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
  appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};

// viewport-fit=cover lets the start screen paint under the notch; safe-area insets pad the content.
export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Fetch the logo font in parallel with the CSS (a <link rel="preload"> in <head>),
  // so the wordmark paints in Relieve instead of flashing the fallback.
  preload("/fonts/relieve.ttf", { as: "font", type: "font/ttf", crossOrigin: "anonymous" });
  return (
    // suppressHydrationWarning: the boot script adds "dark" to <html> before React hydrates.
    <html lang="en" className={`${figtree.variable} ${funnel.variable} ${dmSerif.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        <ServiceWorker />
        <QueryProvider>
          <SmoothScroll>{children}</SmoothScroll>
        </QueryProvider>
        {/* Who we are, for search and answer engines. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={jsonLd({
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: SITE_NAME,
            url: SITE_URL,
            description: SITE_DESCRIPTION,
          })}
        />
      </body>
    </html>
  );
}
