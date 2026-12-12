/**
 * Search-engine helpers: canonical URLs, public team addresses and the
 * site-wide structured data. Everything here describes what the page shows.
 */
import type { Team } from "./types.ts";

/** The one address search engines should index (www is primary). */
export const SITE_URL = "https://www.eksusportshub.com.ng";
export const SITE_NAME = "EKSU Sports Hub";

export const absoluteUrl = (path: string) => new URL(path, SITE_URL).toString();

/** Public team page: the readable slug when the team has one. */
export const teamPath = (team: Pick<Team, "id" | "slug">) => `/teams/${team.slug ?? team.id}`;

/** Teams that belong in search results (not retired or test sides). */
export const isIndexableTeam = (team: Pick<Team, "name" | "active">) => team.active !== false && !/\(test\)/i.test(team.name);

export const organizationLd = () => ({
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: SITE_NAME,
  url: SITE_URL,
  logo: absoluteUrl("/brand/eksu-crest-192.png"),
  description:
    "EKSU Sports Hub publishes live scores, fixtures, results, tables, team and player profiles and sports news for Ekiti State University (EKSU) football. It is an independent site, not an official university website.",
});

/** The installable web app (PWA). Runs in the browser; not listed in app stores. */
export const webApplicationLd = () => ({
  "@type": "WebApplication",
  "@id": `${SITE_URL}/#app`,
  name: SITE_NAME,
  alternateName: ["EKSU Sports Hub app", "EKSU live scores", "EKSU Sports"],
  url: SITE_URL,
  applicationCategory: "SportsApplication",
  applicationSubCategory: "Live scores",
  operatingSystem: "Android, iOS, iPadOS, Windows, macOS (runs in the web browser)",
  browserRequirements: "Requires a modern web browser with JavaScript. Install from Chrome, Edge or Samsung Internet on Android, or Safari on iPhone.",
  installUrl: absoluteUrl("/install"),
  image: absoluteUrl("/brand/app-icon-512.png"),
  isAccessibleForFree: true,
  inLanguage: "en-NG",
  offers: { "@type": "Offer", price: "0", priceCurrency: "NGN" },
  featureList: [
    "Live football scores from EKSU matches",
    "Fixtures and results",
    "League tables and top scorers",
    "Team profiles and squads",
    "Player profiles and statistics",
    "EKSU sports news",
    "Match notifications",
  ],
  description:
    "EKSU Sports Hub is a free, installable web app (PWA) for Ekiti State University football: live scores, fixtures, results, league tables, team profiles, player statistics, sports news and match alerts. Install it from the website; it is not distributed through app stores.",
  publisher: { "@id": `${SITE_URL}/#organization` },
});

export const websiteLd = () => ({
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: SITE_NAME,
  alternateName: ["EKSU Sports", "EKSU Sports Hub live scores", "Ekiti State University Sports Hub"],
  description: "EKSU football live scores, fixtures, results, teams and players.",
  url: SITE_URL,
  inLanguage: "en-NG",
  publisher: { "@id": `${SITE_URL}/#organization` },
});

export const breadcrumbLd = (items: { name: string; path: string }[]) => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: absoluteUrl(it.path) })),
});

/**
 * A competition as a schema.org SportsEvent: its teams and every scheduled or
 * played match (each with its own match page). Only facts held in the database.
 */
export const competitionEventLd = (
  c: { id: string; name: string; description?: string },
  teams: Pick<Team, "id" | "slug" | "name">[],
  matches: { id: string; kickoffAt: string; homeTeam: { name: string }; awayTeam: { name: string }; venue: { name: string } }[],
) => {
  const sorted = [...matches].sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt));
  const venues = [...new Set(sorted.map((m) => m.venue.name).filter((v) => v && v !== "TBC"))];
  return {
    "@type": "SportsEvent",
    name: c.name,
    ...(c.description ? { description: c.description } : {}),
    url: absoluteUrl(`/competitions/${c.id}`),
    sport: "Football",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    ...(sorted.length > 0 ? { startDate: sorted[0].kickoffAt, endDate: sorted[sorted.length - 1].kickoffAt } : {}),
    ...(venues.length > 0 ? { location: venues.map((name) => ({ "@type": "Place", name })) } : {}),
    competitor: teams.map((t) => ({ "@type": "SportsTeam", name: t.name, url: absoluteUrl(teamPath(t)) })),
    subEvent: sorted.map((m) => ({
      "@type": "SportsEvent",
      name: `${m.homeTeam.name} v ${m.awayTeam.name}`,
      startDate: m.kickoffAt,
      url: absoluteUrl(`/matches/${m.id}`),
    })),
  };
};
