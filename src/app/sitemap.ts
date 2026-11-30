import type { MetadataRoute } from "next";
import { getCompetitions, getSitemapMatches, getTeams } from "@/lib/data";
import { allStories } from "@/lib/news/dashboard";
import { absoluteUrl, isIndexableTeam, teamPath } from "@/lib/seo";

/**
 * Every public page worth finding on Google: built from live data on each
 * request, so new teams, fixtures and stories appear without a deploy.
 * Excludes demo matches, draft competitions (hidden by the database), retired
 * or test teams, and all staff/private areas.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [competitions, teams, matches, stories] = await Promise.all([
    getCompetitions().catch(() => []),
    getTeams().catch(() => []),
    getSitemapMatches().catch(() => []),
    allStories().catch(() => []),
  ]);
  const page = (path: string, priority: number, changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"], lastModified?: string) => ({
    url: absoluteUrl(path),
    priority,
    changeFrequency,
    ...(lastModified ? { lastModified } : {}),
  });

  return [
    page("/", 1, "hourly"),
    page("/fixtures", 0.8, "daily"),
    page("/results", 0.8, "daily"),
    page("/table", 0.7, "daily"),
    page("/competitions", 0.7, "weekly"),
    page("/news", 0.8, "daily"),
    page("/predictions", 0.4, "daily"),
    ...competitions.flatMap((c) => [
      page(`/competitions/${c.id}`, 0.8, "daily"),
      page(`/competitions/${c.id}/fixtures`, 0.5, "daily"),
      page(`/competitions/${c.id}/results`, 0.5, "daily"),
      page(`/competitions/${c.id}/teams`, 0.5, "weekly"),
      ...(c.format === "league" ? [page(`/competitions/${c.id}/table`, 0.6, "daily")] : []),
      ...(c.format === "league" || c.regulations ? [page(`/competitions/${c.id}/scorers`, 0.5, "daily")] : []),
    ]),
    ...teams.filter(isIndexableTeam).map((t) => page(teamPath(t), 0.9, "daily")),
    ...matches.map((m) => page(`/matches/${m.id}`, 0.6, "daily", m.updatedAt)),
    ...stories.map((s) => page(`/news/${s.id}`, 0.7, "monthly", s.publishedAt)),
  ];
}
