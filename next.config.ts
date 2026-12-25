import type { NextConfig } from "next";

/** The public site's real address (www is the primary domain; the bare domain redirects to it). */
const CANONICAL = "https://www.eksusportshub.com.ng";
/**
 * The hosts' own addresses for this app (Render today; Vercel/Netlify before).
 * Pages there redirect to the real domain so search engines index one copy.
 */
const HOST_ALIASES = [
  "eksu-sports-hub.onrender.com",
  "eksu-sports-hub.netlify.app",
  "eksu-sports-hub-cn82.vercel.app",
  "eksu-sports-hub-foy2.vercel.app",
  "eksu-sports-hub.vercel.app",
];
/** Private areas: never indexed, even if linked from elsewhere. */
const NOINDEX = ["/admin/:path*", "/media-desk/:path*", "/op/:path*", "/auth/:path*", "/practice/:path*", "/api/:path*", "/notifications"];

const nextConfig: NextConfig = {
  // The server runs in 512 MB (Render free). Keep Next's in-memory page/data
  // cache smaller than its 50 MB default; the on-disk copy still serves hits.
  cacheMaxMemorySize: 24 * 1024 * 1024,
  // Cached pages (articles, player profiles, media) are served stale for at most
  // half an hour; after a longer quiet spell the next visitor gets a fresh one.
  expireTime: 1800,
  // Search engines, AI crawlers and link previews get titles/descriptions in
  // <head> (blocking metadata); people keep the faster streamed version.
  // Replaces Next's default list, so the common preview bots are listed too.
  htmlLimitedBots:
    /Googlebot|Google-InspectionTool|Google-PageRenderer|Mediapartners-Google|AdsBot-Google|Storebot-Google|GoogleOther|bingbot|BingPreview|msnbot|DuckDuckBot|YandexBot|Baiduspider|Applebot|Amazonbot|GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-User|Claude-SearchBot|anthropic-ai|PerplexityBot|Perplexity-User|CCBot|facebookexternalhit|Facebot|meta-externalagent|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|TelegramBot|Pinterest|redditbot|Embedly|Iframely|SkypeUriPreview|vkShare|Yeti/i,
  // Free (Hobby) hosting allows ~5,000 image transformations a month: keep each
  // optimised photo for a month (default is 4 hours) and generate fewer widths.
  images: {
    minimumCacheTTL: 2678400,
    deviceSizes: [640, 828, 1200, 1920],
    imageSizes: [64, 128, 256, 384],
    formats: ["image/webp"],
    // News photos uploaded from the admin dashboard (Supabase Storage, public bucket).
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/news-media/**" }, { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/media-public/**" }],
  },
  // Share cards read fonts and crests from disk at request time.
  outputFileTracingIncludes: {
    "/matches/[id]/card": ["./src/assets/fonts/**", "./public/crests/**", "./public/brand/eksu-crest-192.png"],
  },
  async redirects() {
    // Pages only: /api/* stays reachable on these hosts (the push-notification dispatcher
    // posts to the Render address), and Next's own assets are never redirected.
    return [
      // Short, shareable club addresses (the team page then settles on its canonical address).
      ...["/galacticos", "/eksu-galacticos", "/eksugalacticos", "/teams/eksu-galacticos-fc", "/teams/eksu-galacticos-fa", "/teams/galacticos", "/teams/ad5919a6-4531-49cd-8513-ab4a75826a54"].map((source) => ({
        source,
        destination: "/teams/eksu-galacticos",
        permanent: true,
      })),
      ...HOST_ALIASES.map((host) => ({
        source: "/:path((?!api/|_next/).*)",
        has: [{ type: "host" as const, value: host }],
        destination: `${CANONICAL}/:path`,
        permanent: true,
      })),
      // Short, shareable competition addresses (see src/lib/competition-brands.ts).
      ...["/ens-unity-cup-2026", "/ens-unity-cup"].map((source) => ({
        source,
        destination: "/competitions/e2db92fc-1258-4180-83ae-20b5e79ec136",
        permanent: true,
      })),
    ];
  },
  async headers() {
    return [
      ...NOINDEX.map((source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] })),
      // Crests, brand marks and news photos rarely change: let browsers keep them
      // for a day and revalidate in the background for a week (default: revalidate every view).
      // Photos only: /news and its articles are pages, and must never be held this long.
      ...["/crests/:path*", "/brand/:path*", "/news/:path*/:file([^/]+\\.(?:jpe?g|png|webp|avif|gif|svg))"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      })),
      {
        // The push service worker must never be served stale, and may only load same-origin code.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
