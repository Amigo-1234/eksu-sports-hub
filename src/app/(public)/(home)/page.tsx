import type { Metadata } from "next";
import { AdSlot } from "@/components/ads/AdSlot";
import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { organizationLd, webApplicationLd, websiteLd } from "@/lib/seo";
import { MatchesByCompetition, MatchesByDate } from "@/components/match/MatchList";
import { LiveDot } from "@/components/match/MatchStatusLabel";
import { StandingsTable } from "@/components/standings/StandingsTable";
import { CompetitionLinkList } from "@/components/competition/CompetitionLinkList";
import { LeagueStrip } from "@/components/competition/LeagueStrip";
import { relevantCompetitions } from "@/lib/competition-summary";
import { MyTeamsSection, type PickerTeam } from "@/components/myteams/MyTeamsSection";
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
import { DATA_SOURCE_KIND, getCompetitions, getFeaturedMatchSetting, getMatch, getMatches, getNow, getRegisteredTeamIds, getStandings, getTeams } from "@/lib/data";
import { dateKey, formatKickoff, formatLongDate } from "@/lib/format";
import { matchHref, teamCardMatch } from "@/lib/match";
import { isLive } from "@/lib/status";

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

  const todayOther = todays.filter((m) => !isLive(m.status));
  const laterFixtures = upcoming.filter((m) => dateKey(m.kickoffAt) > today).slice(0, PREVIEW_LIMIT);
  // Fixtures still "scheduled" after kick-off have no score yet: they stay on /results and the
  // match page, but the homepage preview shows matches that actually have an outcome.
  const recentResults = results.filter((m) => dateKey(m.kickoffAt) < today && m.status !== "SCHEDULED").slice(0, PREVIEW_LIMIT);
  const nextUp = upcoming.find((m) => m.status === "SCHEDULED");

  const relevant = relevantCompetitions(competitions, [...live, ...upcoming, ...results], now);
  // Table preview: the most relevant league table where matches have been played (an
  // all-zero table of a competition that has not started tells a visitor nothing).
  // Decided from the results already loaded: one standings read, not one per league.
  const leagues = relevant.filter((c) => c.format === "league");
  const played = new Set(results.filter((m) => m.status === "FULL_TIME").map((m) => m.competitionId));
  const featured = leagues.find((c) => played.has(c.id)) ?? leagues[0] ?? competitions.find((c) => c.format === "league");
  const table = featured ? (await getStandings(featured.id)).slice(0, PREVIEW_LIMIT) : [];

  // My Teams: every team with a public match, grouped by competition for the picker.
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
  const pickerTeams = new Map<string, PickerTeam>();
  const groupMap = new Map<string, Set<string>>();
  for (const m of allMatches) {
    for (const t of [m.homeTeam, m.awayTeam]) {
      pickerTeams.set(t.id, { id: t.id, name: t.name, shortName: t.shortName, code: t.code, colors: t.colors, crest: t.crest });
      const g = groupMap.get(m.competition.name) ?? new Set<string>();
      g.add(t.id);
      groupMap.set(m.competition.name, g);
    }
  }
  // Registered teams (current squads) without a public fixture yet can be followed too.
  const [allTeams, registered] = await Promise.all([getTeams(), getRegisteredTeamIds().catch((): string[] => [])]);
  const registeredOnly = new Set<string>();
  for (const t of allTeams) {
    if (!registered.includes(t.id) || pickerTeams.has(t.id) || /\(test\)/i.test(t.name)) continue;
    pickerTeams.set(t.id, { id: t.id, name: t.name, shortName: t.shortName, code: t.code, colors: t.colors, crest: t.crest });
    registeredOnly.add(t.id);
  }
  if (registeredOnly.size) groupMap.set("Registered teams", registeredOnly);
  const pickerGroups = [...groupMap].map(([name, ids]) => ({
    name,
    teamIds: [...ids].sort((a, b) => pickerTeams.get(a)!.name.localeCompare(pickerTeams.get(b)!.name)),
  }));

  // Each team's own card needs one match (live, else next, else latest): send only those to the browser.
  const cardMatches = [...new Set([...pickerTeams.keys()].map((id) => teamCardMatch(allMatches, id)).filter((m) => m !== undefined))];

  const nothingAtAll = todays.length === 0 && upcoming.length === 0 && results.length === 0;

  return (
    <LiveScoresProvider enabled={DATA_SOURCE_KIND === "live"} renderedLiveIds={live.map((m) => m.id)}>
    <div className="pt-3 sm:pt-4">
      <JsonLd data={[organizationLd(), websiteLd(), webApplicationLd()]} />
      <h1 className="sr-only">EKSU Sports Hub — EKSU football live scores app: fixtures, results, teams and players</h1>
      <p className="mb-2.5 flex items-center gap-2 px-1 text-[11px] font-bold tracking-[0.1em] text-ink-faint uppercase">
        <time dateTime={today}>{formatLongDate(new Date(now).toISOString())}</time>
        <span aria-hidden="true">·</span>
        <span>WAT</span>
      </p>
      {showFeatured && (
        <FeaturedMatchBanner
          match={showFeatured.match}
          kicker={showFeatured.cfg.kicker}
          storyId={showFeatured.cfg.storyId}
          serverNow={now}
        />
      )}
      <LeagueStrip competitions={relevant.length ? relevant : competitions} />
      {pickerTeams.size > 0 && (
        <MyTeamsSection teams={[...pickerTeams.values()]} groups={pickerGroups} matches={cardMatches} serverNow={now} />
      )}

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
            {live.length > 0 ? (
              <section aria-labelledby="live-now">
                <SectionHeader
                  id="live-now"
                  title="Live"
                  href="/live"
                  linkLabel="Live centre"
                  adornment={
                    <span className="flex items-center gap-1.5 rounded-full bg-live-soft px-2 py-0.5 font-sans text-xs font-bold tracking-normal text-live normal-case">
                      <LiveDot />
                      {live.length}
                      <span className="sr-only"> in progress</span>
                    </span>
                  }
                />
                <MatchesByCompetition matches={live} serverNow={now} />
              </section>
            ) : (
              <section aria-label="Live status">
                <div className="flex items-center gap-3 rounded-card border border-line bg-surface py-2 pr-1.5 pl-3">
                  <span className="relative flex size-2 shrink-0 rounded-full bg-ink-faint/60" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold">No live matches right now</p>
                    {nextUp && (
                      <p className="truncate text-xs text-ink-muted">
                        Next: {formatKickoff(nextUp.kickoffAt, now)} · {nextUp.homeTeam.shortName} v{" "}
                        {nextUp.awayTeam.shortName}
                      </p>
                    )}
                  </div>
                  {nextUp && (
                    <Link
                      href={matchHref(nextUp.id)}
                      aria-label={`Next match: ${nextUp.homeTeam.name} versus ${nextUp.awayTeam.name}`}
                      className="grid size-9 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-subtle hover:text-ink"
                    >
                      <ChevronRightIcon size={18} />
                    </Link>
                  )}
                </div>
              </section>
            )}

            {todayOther.length > 0 && (
              <section aria-labelledby="today">
                <SectionHeader
                  id="today"
                  title={live.length > 0 ? "Also today" : "Today"}
                  href="/fixtures"
                  linkLabel="Fixtures"
                />
                <MatchesByCompetition matches={todayOther} serverNow={now} />
              </section>
            )}

            <section aria-labelledby="upcoming">
              <SectionHeader id="upcoming" title="Upcoming" href="/fixtures" linkLabel="All fixtures" />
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
              <SectionHeader id="results" title="Results" href="/results" linkLabel="All results" />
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
              </section>
            )}
            <Link
              href="/predictions"
              className="flex items-center gap-3 rounded-card border border-line bg-gradient-to-r from-accent-100 to-surface px-3 py-3 shadow-card transition-colors hover:border-accent-400"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-400 text-ink" aria-hidden="true">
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
        <h2 id="about-app" className="font-display text-lg font-extrabold uppercase">EKSU Sports Hub — the EKSU live score app</h2>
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
