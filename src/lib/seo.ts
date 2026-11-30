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
  description: "Live scores, fixtures, results, tables and sports news for Ekiti State University (EKSU).",
});

export const websiteLd = () => ({
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: SITE_NAME,
  alternateName: ["EKSU Sports", "Ekiti State University Sports Hub"],
  url: SITE_URL,
  inLanguage: "en-NG",
  publisher: { "@id": `${SITE_URL}/#organization` },
});

export const breadcrumbLd = (items: { name: string; path: string }[]) => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: absoluteUrl(it.path) })),
});
