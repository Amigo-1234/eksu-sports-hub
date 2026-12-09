import type { MetadataRoute } from "next";

/**
 * Web app manifest: what makes EKSU Sports Hub installable from the browser.
 * Chrome on Android only offers "Install app" when there is a 192px and a
 * 512px icon; maskable icons keep the crest inside the round/squircle mask.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "EKSU Sports Hub — EKSU Live Scores",
    short_name: "EKSU Sports",
    description:
      "EKSU Sports Hub is a free, installable web app for Ekiti State University football: live scores, fixtures, results, tables, team profiles, player statistics and sports news.",
    lang: "en-NG",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f4f2f1",
    theme_color: "#ffffff",
    categories: ["sports", "news"],
    icons: [
      { src: "/brand/eksu-crest-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/app-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/app-icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/brand/app-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png", purpose: "any" },
    ],
    shortcuts: [
      { name: "Live scores", short_name: "Live", url: "/live", icons: [{ src: "/brand/eksu-crest-192.png", sizes: "192x192" }] },
      { name: "Fixtures", url: "/fixtures", icons: [{ src: "/brand/eksu-crest-192.png", sizes: "192x192" }] },
      { name: "Results", url: "/results", icons: [{ src: "/brand/eksu-crest-192.png", sizes: "192x192" }] },
      { name: "Players", url: "/players", icons: [{ src: "/brand/eksu-crest-192.png", sizes: "192x192" }] },
    ],
  };
}
