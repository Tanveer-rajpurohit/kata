import "@repo/ui/styles.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { DM_Serif_Display, Figtree, Funnel_Display } from "next/font/google";
import { preload } from "react-dom";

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
  title: "Kata · Event tickets",
  description: "Find an event, hold seats for five minutes, confirm your tickets.",
};

// viewport-fit=cover lets the start screen paint under the notch; safe-area insets pad the content.
export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Fetch the logo font in parallel with the CSS (a <link rel="preload"> in <head>),
  // so the wordmark paints in Relieve instead of flashing the fallback.
  preload("/fonts/relieve.ttf", { as: "font", type: "font/ttf", crossOrigin: "anonymous" });
  return (
    <html lang="en" className={`${figtree.variable} ${funnel.variable} ${dmSerif.variable}`}>
      <body>{children}</body>
    </html>
  );
}
