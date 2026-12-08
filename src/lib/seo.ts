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
  operatingSystem: "Any (web browser; installable on Android, iPhone and desktop)",
  browserRequirements: "Requires a modern web browser with JavaScript.",
  offers: { "@type": "Offer", price: "0", priceCurrency: "NGN" },
  description: "EKSU football live scores, fixtures, results, league tables, team and player profiles, and match alerts — installable from the browser.",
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
