import type { Metadata } from "next";
import { AdSlot } from "@/components/ads/AdSlot";
import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { organizationLd, webApplicationLd, websiteLd } from "@/lib/seo";
import { MatchesByCompetition, MatchesByDate } from "@/components/match/MatchList";
import { LiveDot } from "@/components/match/MatchStatusLabel";
import { RecordNote } from "@/components/standings/RecordNote";
import { missingFromTable, tableNote } from "@/lib/missing-results";
import { StandingsTable } from "@/components/standings/StandingsTable";
import { CompetitionLinkList } from "@/components/competition/CompetitionLinkList";
import { DateStrip } from "@/components/competition/DateStrip";
import { Spotlight } from "@/components/home/Spotlight";
import { FreshPage } from "@/components/ui/FreshPage";
import { LeagueStrip } from "@/components/competition/LeagueStrip";
import { relevantCompetitions } from "@/lib/competition-summary";
import { MyTeamsSection } from "@/components/myteams/MyTeamsSection";
import { OpenOnboardingButton } from "@/components/onboarding/Onboarding";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { BellIcon, DownloadIcon } from "@/components/ui/icons";
import { DemoNotice } from "@/components/ui/DemoNotice";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { CalendarIcon, ChevronRightIcon, ClockIcon, TrophyIcon } from "@/components/ui/icons";
import { LiveScoresProvider } from "@/components/realtime/LiveScores";
import { NewsSection } from "@/components/news/NewsSection";
import { FeaturedMatchBanner } from "@/components/match/FeaturedMatchBanner";
import { featuredMatchVisible, resolveFeatured } from "@/lib/featured-match";
import { DATA_SOURCE_KIND, getCompetitions, getFeaturedMatchSetting, getMatch, getMatches, getNow, getStandings } from "@/lib/data";
import { dateKey } from "@/lib/format";
import { slimMatch } from "@/lib/match";
import { dayRange } from "@/lib/days";
import { spotlightMatches, todaysGames } from "@/lib/spotlight";

/*
 * The same for everyone (a fan's teams and stars are added in the browser), so
 * the finished page is kept and served straight away, and rebuilt in the
 * background at most every 30 seconds; at once after an admin change. Scores,
 * minutes and kick-offs still arrive live (LiveScoresProvider).
 */
export const dynamic = "force-static";
export const revalidate = 30;

const PREVIEW_LIMIT = 5;

export const metadata: Metadata = {
  title: { absolute: "EKSU Sports Hub — EKSU Football Live Scores, Fixtures, Results, Teams & Players" },
  description:
    "EKSU Sports Hub is a live-score web app for Ekiti State University (EKSU) football: live scores, fixtures, results, league tables, team and player profiles, squads and sports news. Install it from your browser.",
  alternates: { canonical: "/" },
};

export default async function HomePage() {
  const now = await getNow();
  const today = dateKey(now);

  const [live, todays, upcoming, results, competitions, featuredSetting] = await Promise.all([
    getMatches({ scope: "live" }),
    getMatches({ date: today }),
    getMatches({ scope: "upcoming" }),
    getMatches({ scope: "results" }),
    getCompetitions(),
    getFeaturedMatchSetting(),
  ]);

  const games = todaysGames(live, todays);
  const laterFixtures = upcoming.filter((m) => dateKey(m.kickoffAt) > today).slice(0, PREVIEW_LIMIT);
  // Fixtures still "scheduled" after kick-off have no score yet: they stay on /results and the
  // match page, but the homepage preview shows matches that actually have an outcome.
  const recentResults = results.filter((m) => dateKey(m.kickoffAt) < today && m.status !== "SCHEDULED").slice(0, PREVIEW_LIMIT);
  const busy = [...new Set([...live, ...todays, ...upcoming, ...results].map((m) => dateKey(m.kickoffAt)))].sort();

  const relevant = relevantCompetitions(competitions, [...live, ...upcoming, ...results], now);
  // Table preview: the most relevant league table where matches have been played (an
  // all-zero table of a competition that has not started tells a visitor nothing).
  // Decided from the results already loaded: one standings read, not one per league.
  const leagues = relevant.filter((c) => c.format === "league");
  const played = new Set(results.filter((m) => m.status === "FULL_TIME").map((m) => m.competitionId));
  const featured = leagues.find((c) => played.has(c.id)) ?? leagues[0] ?? competitions.find((c) => c.format === "league");
  const standings = featured ? await getStandings(featured.id) : [];
  const table = standings.slice(0, PREVIEW_LIMIT);
  const tableGaps = featured ? tableNote(missingFromTable(standings, results.filter((m) => m.competitionId === featured.id), now)) : null;

  const allMatches = [...live, ...upcoming, ...results];
  const featuredCfg = resolveFeatured(featuredSetting);
  // Postponed or cancelled matches are not in the lists above: read the featured match directly.
  const featuredMatch = featuredCfg
    ? (allMatches.find((m) => m.id === featuredCfg.matchId) ?? (await getMatch(featuredCfg.matchId).catch(() => null)) ?? undefined)
    : undefined;
  const showFeatured =
    featuredCfg && featuredMatch && featuredMatchVisible(featuredMatch.kickoffAt, now, featuredCfg.hideAfterHours)
      ? { cfg: featuredCfg, match: featuredMatch }
      : null;
  const spotlight = spotlightMatches(live, upcoming, results, showFeatured?.match.id);
  const nothingAtAll = todays.length === 0 && upcoming.length === 0 && results.length === 0;

  return (
    <LiveScoresProvider enabled={DATA_SOURCE_KIND === "live"} renderedLiveIds={live.map((m) => m.id)}>
    <div className="pt-3 sm:pt-4">
      <FreshPage renderedAt={now} />
      <JsonLd data={[organizationLd(), websiteLd(), webApplicationLd()]} />
      <h1 className="sr-only">EKSU Sports Hub — EKSU football live scores app: fixtures, results, teams and players</h1>
      {showFeatured && (
        <FeaturedMatchBanner
          match={showFeatured.match}
          kicker={showFeatured.cfg.kicker}
          storyId={showFeatured.cfg.storyId}
          serverNow={now}
        />
      )}
      <Spotlight matches={spotlight.map(slimMatch)} serverNow={now} />
      <DateStrip base="/matches" days={dayRange(today, today, busy, 7)} selected={today} today={today} all={false} busy={busy} away />
      <div className="mt-3">
        <LeagueStrip competitions={relevant.length ? relevant : competitions} />
      </div>
      <MyTeamsSection />

      {nothingAtAll ? (
        <EmptyState
          icon={<CalendarIcon size={18} />}
          title="No matches scheduled"
          description="Fixtures will appear here as soon as the organisers publish them."
          action={{ href: "/competitions", label: "Browse competitions" }}
        />
      ) : (
        <div className="grid gap-x-5 gap-y-5 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 space-y-5">
            {games.length > 0 && (
              <section aria-labelledby="today">
                <SectionHeader
                  id="today"
                  title="Today"
                  href="/matches"
                  linkLabel="All games"
                  adornment={
                    live.length > 0 && (
                      <Link href="/live" className="flex items-center gap-1.5 rounded-full bg-live-soft px-2.5 py-1 text-xs font-bold text-live">
                        <LiveDot />
                        {live.length} live
                      </Link>
                    )
                  }
                />
                <MatchesByCompetition matches={games} serverNow={now} />
              </section>
            )}

            <section aria-labelledby="upcoming">
              <SectionHeader id="upcoming" title="Coming up" href="/fixtures" linkLabel="All fixtures" />
              {laterFixtures.length > 0 ? (
                <MatchesByDate matches={laterFixtures} serverNow={now} />
              ) : (
                <EmptyState
                  icon={<CalendarIcon size={18} />}
                  title="No upcoming fixtures"
                  description="Your next fixtures will appear here."
                />
              )}
            </section>

            <section aria-labelledby="results">
              <SectionHeader id="results" title="Latest results" href="/results" linkLabel="All results" />
              {recentResults.length > 0 ? (
                <MatchesByDate matches={recentResults} serverNow={now} />
              ) : (
                <EmptyState
                  icon={<ClockIcon size={18} />}
                  title="No results yet"
                  description="Completed matches will appear here."
                />
              )}
            </section>

            <NewsSection />
          </div>

          <aside className="min-w-0 space-y-5 lg:sticky lg:top-[calc(var(--header-total)+1rem)] lg:self-start" aria-label="Tables and competitions">
            {featured && table.length > 0 && (
              <section aria-labelledby="table-preview">
                <SectionHeader
                  id="table-preview"
                  title="Table"
                  href={`/competitions/${featured.id}/table`}
                  linkLabel="Full table"
                />
                <StandingsTable
                  rows={table}
                  caption={`${featured.name} — top ${table.length}`}
                  title={featured.name}
                  compact
                />
                <RecordNote text={tableGaps} href={`/competitions/${featured.id}/results`} />
              </section>
            )}
            <Link
              href="/predictions"
              className="on-dark flex items-center gap-3 rounded-3xl bg-[radial-gradient(120%_160%_at_0%_50%,#4a3206_0%,transparent_65%)] px-4 py-4"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-400 text-[#1c1719]" aria-hidden="true">
                <TrophyIcon size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">Prediction league</span>
                <span className="block text-xs text-ink-muted">Predict scores, earn points, top the leaderboard</span>
              </span>
              <ChevronRightIcon size={16} className="shrink-0 text-ink-faint" />
            </Link>
            <section aria-labelledby="competitions">
              <SectionHeader id="competitions" title="Competitions" href="/competitions" linkLabel="All" />
              <CompetitionLinkList competitions={relevant.length ? relevant : competitions} />
            </section>
            <OpenOnboardingButton className="flex w-full items-center gap-3 rounded-card border border-line bg-surface px-3 py-3 text-left shadow-card transition-colors hover:bg-subtle">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-fg" aria-hidden="true">
                <DownloadIcon size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Install the app &amp; get match alerts</span>
                <span className="block text-xs text-ink-muted">Home Screen access, goals and results as they happen</span>
              </span>
              <BellIcon size={18} className="shrink-0 text-ink-faint" />
            </OpenOnboardingButton>
            <ThemeToggle variant="row" className="lg:hidden" />
          </aside>
        </div>
      )}

      <section aria-labelledby="about-app" className="mt-6 rounded-card border border-line bg-surface p-4">
        <h2 id="about-app" className="text-[17px] font-bold">EKSU Sports Hub — the EKSU live score app</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-muted">
          Free, installable web app for Ekiti State University football: live scores, fixtures, results, league tables, team profiles, player
          statistics and sports news. Install it from your browser on iPhone or Android — no app store needed.
        </p>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold">
          <Link href="/install" className="text-brand-fg hover:underline">Install the app</Link>
          <Link href="/players" className="text-brand-fg hover:underline">Player profiles</Link>
          <Link href="/about" className="text-brand-fg hover:underline">About EKSU Sports Hub</Link>
        </p>
      </section>
      <AdSlot />
      <DemoNotice />
    </div>
    </LiveScoresProvider>
  );
}
