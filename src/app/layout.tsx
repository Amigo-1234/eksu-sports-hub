import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter } from "next/font/google";
import "./globals.css";

// "optional": on a slow first visit the body text stays in the system font for that page
// instead of re-wrapping when Inter arrives (layout shift); Inter is cached for the next page.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "optional" });
const barlow = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["700", "800"], // 600 was unused: one font file fewer on every first visit
  variable: "--font-barlow",
  display: "swap",
});

export const metadata: Metadata = {
  // Shared links and previews always point at the real domain.
  metadataBase: new URL("https://www.eksusportshub.com.ng"),
  title: {
    default: "EKSU Sports Hub — EKSU Football Live Scores, Fixtures, Results, Teams & Players",
    template: "%s · EKSU Sports Hub",
  },
  description:
    "EKSU football live scores, fixtures, results, tables, teams and players for Ekiti State University sport.",
  applicationName: "EKSU Sports Hub",
  appleWebApp: { capable: true, title: "EKSU Sports", statusBarStyle: "default" },
  // Google Search Console "HTML tag" verification (optional; DNS verification needs nothing here).
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-NG" className={`${inter.variable} ${barlow.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">{children}</body>
    </html>
  );
}
