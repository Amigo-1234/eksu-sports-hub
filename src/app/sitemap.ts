import type { MetadataRoute } from "next";
import { getCompetitions, getPlayerDirectory, getSitemapMatches, getTeams } from "@/lib/data";
import { crestOf } from "@/lib/crests";
import { mediaSitemapEntries } from "@/lib/media/public";
import { PLATFORM_PUBLISHER } from "@/lib/media/publisher";
import { allStories } from "@/lib/news/dashboard";
import { absoluteUrl, isIndexableTeam, teamPath } from "@/lib/seo";

/**
 * Every public page worth finding on Google: built from live data on each
 * request, so new teams, players, fixtures and stories appear without a
 * deploy. Excludes demo matches, draft competitions (hidden by the database),
 * retired or test teams, placeholder or hidden players, and all staff/private
 * areas. lastModified is only set where a real change date is known.
 * News photos and team crests are listed as images (Google Images).
 * Always rendered on request (never prerendered at build time).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // No fallbacks: if any source fails the sitemap answers 500 and search
  // engines retry later, keeping the URLs they already know. A partial
  // sitemap would instead tell them hundreds of pages had gone.
  const [competitions, teams, matches, stories, players, media] = await Promise.all([
    getCompetitions(),
    getTeams(),
    getSitemapMatches(),
    allStories({ strict: true }),
    getPlayerDirectory(),
    mediaSitemapEntries(),
  ]);
  const page = (
    path: string,
    priority: number,
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"],
    lastModified?: string | null,
    images?: string[],
  ) => ({
    url: absoluteUrl(path),
    priority,
    changeFrequency,
    ...(lastModified ? { lastModified } : {}),
    ...(images && images.length ? { images: images.map(absoluteUrl) } : {}),
  });
  const indexableTeamIds = new Set(teams.filter(isIndexableTeam).map((t) => t.id));
  // A team page changes when one of its matches does (fixture added, result, line-up).
  const teamUpdated = new Map<string, string>();
  for (const m of matches) for (const t of m.teamIds) if (!teamUpdated.has(t) || m.updatedAt > teamUpdated.get(t)!) teamUpdated.set(t, m.updatedAt);

  return [
    page("/", 1, "hourly"),
    page("/matches", 0.8, "hourly"),
    page("/fixtures", 0.8, "daily"),
    page("/results", 0.8, "daily"),
    page("/table", 0.7, "daily"),
    page("/competitions", 0.7, "weekly"),
    page("/news", 0.8, "daily"),
    page("/media", 0.7, "daily"),
    page(PLATFORM_PUBLISHER.path, 0.6, "daily"),
    page("/players", 0.8, "daily"),
    page("/install", 0.6, "monthly"),
    page("/about", 0.5, "monthly"),
    page("/predictions", 0.4, "daily"),
    ...competitions.flatMap((c) => [
      page(`/competitions/${c.id}`, 0.8, "daily"),
      page(`/competitions/${c.id}/fixtures`, 0.5, "daily"),
      page(`/competitions/${c.id}/results`, 0.5, "daily"),
      page(`/competitions/${c.id}/teams`, 0.5, "weekly"),
      ...(c.format === "league" ? [page(`/competitions/${c.id}/table`, 0.6, "daily")] : []),
      ...(c.format === "league" || c.regulations ? [page(`/competitions/${c.id}/scorers`, 0.5, "daily")] : []),
    ]),
    ...teams.filter(isIndexableTeam).map((t) => page(teamPath(t), 0.9, "daily", teamUpdated.get(t.id) ?? null, crestOf(t) ? [crestOf(t)!] : [])),
    ...[...players.byId.values()]
      .filter((e) => e.teams.some((t) => indexableTeamIds.has(t.teamId)))
      .map((e) => page(e.path, 0.7, "weekly", e.player.lastActivityAt)),
    ...matches.map((m) => page(`/matches/${m.id}`, 0.6, "daily", m.updatedAt)),
    ...media.map((m) => page(`/media/${m.slug}`, 0.6, "monthly", m.updatedAt)),
    ...stories.map((s) =>
      page(`/news/${s.id}`, 0.7, "monthly", s.publishedAt, [s.image?.src, ...s.gallery.map((g) => g.src)].filter((src): src is string => Boolean(src))),
    ),
  ];
}
