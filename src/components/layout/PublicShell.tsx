import type { ReactNode } from "react";
import Script from "next/script";
import { ADSENSE_CLIENT } from "@/lib/ads";
import { Suspense } from "react";
import { NavProgress } from "./NavProgress";
import { THEME_SCRIPT } from "@/lib/theme";
import { AppHeader } from "./AppHeader";
import { BottomNav } from "./BottomNav";
import { SiteFooter } from "./SiteFooter";
import { AlertsProvider } from "@/components/notifications/AlertsProvider";
import { Onboarding } from "@/components/onboarding/Onboarding";
import { VisitorGate } from "@/components/visitor/VisitorGate";
import { INSTALL_CAPTURE_SCRIPT } from "@/components/onboarding/install-prompt";
import { NavigationTracker } from "@/components/ui/BackLink";
import { DATA_SOURCE_KIND } from "@/lib/data";
import { pushNotificationsEnabled } from "@/lib/notifications/server";

/**
 * Chrome for the public app: header, content area, footer, bottom nav.
 *
 * The same for every visitor, so pages can be cached: the theme is applied
 * before paint by a small script, and the live badge and "new article" dot
 * come from /api/shell in the browser (see shell-status.ts). Do not read
 * cookies, headers or match data here.
 */
export function PublicShell({ children }: { children: ReactNode }) {
  // Alerts need real match IDs (live data) and the server flag; the VAPID key comes from Vault.
  const alerts = DATA_SOURCE_KIND === "live" && pushNotificationsEnabled();
  // The light sign-in needs live data and the server-only service key.
  const visitors = DATA_SOURCE_KIND === "live" && Boolean(process.env.SUPABASE_SECRET_KEY);
  return (
    <div data-theme-root suppressHydrationWarning className="flex min-h-dvh flex-col bg-canvas text-ink">
    <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
    <AlertsProvider available={alerts}>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-accent-500 px-4 py-2 font-semibold text-canvas focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <AppHeader />
      <Suspense fallback={null}>
        <NavProgress />
      </Suspense>
      {/* At least a screen tall, so the footer never shows and then jumps while a page streams in. */}
      <main
        id="main"
        className="mx-auto w-full max-w-7xl flex-1 px-3 lg:min-h-dvh pb-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom)+1.25rem)] sm:px-4 lg:pb-12"
      >
        {children}
      </main>
      <SiteFooter />
      <BottomNav />
      <NavigationTracker />
      <VisitorGate enabled={visitors} />
      <Onboarding />
      {ADSENSE_CLIENT && (
        <Script
          id="adsense"
          async
          // After the page has loaded and the browser is idle: ads never compete with
          // scores, photos or fonts for a slow connection (≈230 KB of Google scripts).
          strategy="lazyOnload"
          crossOrigin="anonymous"
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
        />
      )}
      {/* Capture the native install prompt before hydration (it can fire early). */}
      <script dangerouslySetInnerHTML={{ __html: INSTALL_CAPTURE_SCRIPT }} />
    </AlertsProvider>
    </div>
  );
}
