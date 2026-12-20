import type { Metadata } from "next";
import Link from "next/link";
import { indexNowHistory } from "@/lib/indexnow";
import { formatWatDateTime } from "@/lib/admin/time";
import { Card, PageTitle } from "@/components/admin/ui";
import sitemap from "@/app/sitemap";
import { getPlayerDirectory, getSitemapMatches, getTeams } from "@/lib/data";
import { crestOf } from "@/lib/crests";
import { allStories } from "@/lib/news/dashboard";
import { isIndexableTeam, SITE_URL, teamPath } from "@/lib/seo";

export const metadata: Metadata = { title: "SEO" };

function Stat({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <p className="text-xs font-bold tracking-wide text-ink-muted uppercase">{label}</p>
      <p className="mt-1 font-display text-4xl leading-none font-extrabold tabular-nums">{value}</p>
      {note && <p className="mt-1 text-xs text-ink-muted">{note}</p>}
    </div>
  );
}

/**
 * What search engines can find, from our own data only. This page cannot see
 * Google's index: use Search Console for indexing status.
 */
export default async function SeoPage() {
  const [teams, players, stories, matches, urls] = await Promise.all([
    getTeams().catch(() => []),
    getPlayerDirectory().catch(() => null),
    allStories().catch(() => []),
    getSitemapMatches().catch(() => []),
    sitemap().catch(() => []),
  ]);
  const publicTeams = teams.filter(isIndexableTeam);
  const teamsWithPlayers = new Set([...(players?.byId.values() ?? [])].flatMap((e) => e.teams.map((t) => t.teamId)));
  const noCrest = publicTeams.filter((t) => !crestOf(t));
  const noPlayers = publicTeams.filter((t) => !teamsWithPlayers.has(t.id));
  const noImage = stories.filter((s) => !s.image);
  const badAlt = stories.filter((s) => [s.image, ...s.gallery].some((i) => i && i.alt.trim().length < 5));
  const playerCount = players?.byId.size ?? 0;
  const playerUrls = urls.filter((u) => u.url.includes("/players/")).length;

  return (
    <>
      <PageTitle
        title="SEO"
        description="What search engines can discover, counted from the site's own data. This page does not know whether Google has indexed a page — check Google Search Console for that."
      />
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Sitemap URLs" value={urls.length} />
        <Stat label="Public teams" value={publicTeams.length} />
        <Stat label="Player profiles" value={playerCount} note={playerCount ? `${playerUrls} in sitemap` : "Database update not applied yet"} />
        <Stat label="News stories" value={stories.length} />
        <Stat label="Match pages" value={matches.length} />
        <Stat label="Images in sitemap" value={urls.reduce((n, u) => n + ((u as { images?: string[] }).images?.length ?? 0), 0)} />
      </div>
      <p className="mt-3 text-sm">
        Sitemap: <a href={`${SITE_URL}/sitemap.xml`} className="font-semibold text-brand-700 underline" target="_blank" rel="noreferrer">{SITE_URL}/sitemap.xml</a> · Robots:{" "}
        <a href={`${SITE_URL}/robots.txt`} className="font-semibold text-brand-700 underline" target="_blank" rel="noreferrer">robots.txt</a>
      </p>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card
          title="Search engine notifications (IndexNow)"
          description="Sent automatically when a story is published, a match is added or finishes, or a player is edited. Reaches Bing and other IndexNow search engines; Google uses the sitemap and Search Console instead. 200/202 means accepted. This log resets when the server restarts."
        >
          {indexNowHistory().length === 0 ? (
            <p className="px-4 py-3 text-sm text-ink-muted">Nothing sent since the server last started.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-line overflow-auto text-sm">
              {indexNowHistory().map((h) => (
                <li key={h.at + h.reason} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2">
                  <span className="text-ink-muted tabular-nums">{formatWatDateTime(h.at)}</span>
                  <span className="font-semibold">{h.reason}</span>
                  <span>{h.urls} page{h.urls === 1 ? "" : "s"}</span>
                  <span className={typeof h.status === "number" && h.status < 300 ? "font-bold text-win" : "font-bold text-loss"}>{h.status}</span>
                  {h.detail && <span className="w-full text-xs text-ink-muted">{h.detail}</span>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={`Public teams with no player profiles (${noPlayers.length})`} description="Their squad pages have no linked players. Register the squad (or clear screening) to give these players profiles.">
          <ul className="max-h-80 space-y-1 overflow-auto px-4 py-3 text-sm">
            {noPlayers.map((t) => <li key={t.id}><Link href={teamPath(t)} className="text-brand-700 hover:underline" target="_blank">{t.name}</Link></li>)}
          </ul>
        </Card>
        <Card title={`Public teams without a crest (${noCrest.length})`} description="Crests appear in search previews and Google Images.">
          <ul className="max-h-80 space-y-1 overflow-auto px-4 py-3 text-sm">
            {noCrest.map((t) => <li key={t.id}><Link href={teamPath(t)} className="text-brand-700 hover:underline" target="_blank">{t.name}</Link></li>)}
          </ul>
        </Card>
        <Card title={`Stories without a lead photo (${noImage.length})`} description="Photos help stories appear in Google Images and Discover.">
          <ul className="max-h-80 space-y-1 overflow-auto px-4 py-3 text-sm">
            {noImage.map((s) => <li key={s.id}><Link href={`/news/${s.id}`} className="text-brand-700 hover:underline" target="_blank">{s.headline}</Link></li>)}
          </ul>
        </Card>
        <Card title={`Stories with weak photo descriptions (${badAlt.length})`} description="Alt text under 5 characters. Describe what each photo shows.">
          <ul className="max-h-80 space-y-1 overflow-auto px-4 py-3 text-sm">
            {badAlt.map((s) => <li key={s.id}><Link href={`/news/${s.id}`} className="text-brand-700 hover:underline" target="_blank">{s.headline}</Link></li>)}
          </ul>
        </Card>
      </div>
    </>
  );
}
