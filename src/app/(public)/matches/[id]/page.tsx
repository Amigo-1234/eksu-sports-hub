import type { Metadata } from "next";
import { MediaSection } from "@/components/media/MediaSection";
import { AdSlot } from "@/components/ads/AdSlot";
import { notFound } from "next/navigation";
import { HeadToHeadPanel, type PreMatchTeam } from "@/components/match/MatchPanels";
import { LiveLineupsPanel, LiveMatchHero, LiveMatchProvider, LiveStatsPanel, LiveSummaryPanel } from "@/components/realtime/LiveMatch";
import { LiveMatchAlerts, LiveSoundControls } from "@/components/realtime/LiveAlerts";
import { MatchTabs } from "@/components/match/MatchTabs";
import { FollowPrompt } from "@/components/team/FollowPrompt";
import { identityOf } from "@/lib/team-identity";
import { FanZone } from "@/components/fan/FanZone";
import { PredictionPrizeBanner } from "@/components/fan/PredictionPrizeBanner";
import { predictionPrizeFor } from "@/lib/prediction-prizes";
import { MatchAlertsButton } from "@/components/notifications/MatchAlertsButton";
import { ShareMatchCard } from "@/components/share/ShareMatchCard";
import { AudienceTracker } from "@/components/audience/AudienceTracker";
import { DemoNotice } from "@/components/ui/DemoNotice";
import Link from "next/link";
import { DATA_SOURCE_KIND, getHeadToHead, getJerseyNames, getMatch, getMatches, getPastMatch, getNow, getPlayerLinks, getStandings } from "@/lib/data";
import { playerHref } from "@/lib/players";
import { outcomeFor } from "@/lib/match";
import { isLive, isNoResult, showsScore } from "@/lib/status";
import type { FormResult, MatchDetail, PublicLineup, StandingRow, Team } from "@/lib/types";
import { predictFrom } from "@/lib/predicted-lineup";
import { JsonLd } from "@/components/seo/JsonLd";
import { NewsTile } from "@/components/news/NewsTiles";
import { allStories } from "@/lib/news/dashboard";
import { storyItems } from "@/lib/news/source";
import { absoluteUrl, breadcrumbLd, teamPath } from "@/lib/seo";

const WAT_DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
const WAT_TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Lagos" });

const WAT_DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });

/** Recorded goals with named scorers, e.g. "Akerele Joshua 19', Ogungbemi Desmond 51'". Unnamed scorers are left out, never guessed. */
function goalLine(m: MatchDetail): string {
  const goals = (m.events ?? [])
    .filter((e) => (e.type === "GOAL" || e.type === "PENALTY_GOAL" || e.type === "OWN_GOAL") && e.player?.name)
    .map((e) => `${e.player.name}${e.type === "PENALTY_GOAL" ? " (pen)" : e.type === "OWN_GOAL" ? " (og)" : ""} ${e.minute}${e.addedTime ? `+${e.addedTime}` : ""}'`);
  return goals.join(", ");
}

/** The venue's name, unless it is still a placeholder. */
const venueName = (m: MatchDetail) => (m.venue?.name && !/to be confirmed|\btbc\b|\btba\b/i.test(m.venue.name) ? m.venue.name : null);

/** One factual sentence for search results: the result, or a preview with kick-off and venue. */
function matchSummary(m: MatchDetail, now: number): string {
  const day = WAT_DAY.format(new Date(m.kickoffAt));
  const at = venueName(m) ? ` at ${venueName(m)}` : "";
  if (m.status === "FULL_TIME" && m.score) {
    const goals = goalLine(m);
    return `Full-time: ${m.homeTeam.name} ${m.score.home}–${m.score.away} ${m.awayTeam.name} in ${m.competition.name} (${m.round}) on ${day}${at}.${goals ? ` Goals: ${goals}.` : ""} Line-ups and match stats.`;
  }
  if (isLive(m.status) && m.score) {
    return `Live: ${m.homeTeam.name} ${m.score.home}–${m.score.away} ${m.awayTeam.name} in ${m.competition.name}${at}. Follow the live score, goals and line-ups.`;
  }
  if (m.status === "SCHEDULED" && Date.parse(m.kickoffAt) < now - 3 * 3_600_000) {
    return `${m.homeTeam.name} v ${m.awayTeam.name}, ${m.competition.name} (${m.round}), was scheduled for ${day}${at}. No result has been recorded yet.`;
  }
  if (m.status === "SCHEDULED") {
    return `Match preview: ${m.homeTeam.name} v ${m.awayTeam.name}, ${m.competition.name} (${m.round}). Kick-off ${day}, ${WAT_TIME.format(new Date(m.kickoffAt))} WAT${at}. Form, head-to-head and live score.`;
  }
  return `${m.homeTeam.name} v ${m.awayTeam.name}, ${m.competition.name} on ${day}${at}${m.statusNote ? `: ${m.statusNote}` : ""}.`;
}

export async function generateMetadata({ params }: PageProps<"/matches/[id]">): Promise<Metadata> {
  const m = await getMatch((await params).id);
  if (!m) return { title: "Match not found", robots: { index: false } };
  const now = await getNow();
  const mid = showsScore(m.status) && m.score ? `${m.score.home}–${m.score.away}` : "v";
  // The date makes each meeting of the same two teams distinct in search results.
  const title = `${m.homeTeam.name} ${mid} ${m.awayTeam.name} — ${WAT_DATE.format(new Date(m.kickoffAt))} · ${m.competition.name}`;
  const description = matchSummary(m, now);
  const image = { url: `/matches/${m.id}/card?format=wide`, width: 1200, height: 630, alt: title };
  return {
    title,
    description,
    alternates: { canonical: `/matches/${m.id}` },
    // Demo/test matches stay out of search results.
    robots: m.isDemo ? { index: false, follow: false } : undefined,
    openGraph: { title, description, url: `/matches/${m.id}`, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

/** "2026-12-03T10:00:00+01:00": an ISO time in Africa/Lagos (WAT, UTC+1, no daylight saving). */
function watIso(iso: string): string {
  const d = new Date(Date.parse(iso) + 3_600_000);
  return `${d.toISOString().slice(0, 19)}+01:00`;
}

/**
 * Postal address of a venue, from facts we can stand behind: EKSU venues are
 * on the Ekiti State University campus in Ado-Ekiti; otherwise only a state
 * named in the venue itself ("Legacy Stadium, Lagos State"). Null: unknown.
 */
function venueAddress(name: string): Record<string, string> | null {
  if (/\b(eksu|ekiti state university)\b/i.test(name)) {
    return { "@type": "PostalAddress", streetAddress: "Ekiti State University", addressLocality: "Ado-Ekiti", addressRegion: "Ekiti State", addressCountry: "NG" };
  }
  const state = name.match(/([A-Z][A-Za-z-]+(?: [A-Z][A-Za-z-]+)?) State\b/);
  return state ? { "@type": "PostalAddress", addressRegion: `${state[1]} State`, addressCountry: "NG" } : null;
}

/**
 * Google Event markup for a match — only when the essentials are verified:
 * a real kick-off time and a confirmed venue with a known address. Matches
 * with a venue still "to be confirmed" get breadcrumbs only (the page stays
 * indexable). Nothing is invented: no ticket offers (matches are free), no
 * organiser we cannot verify, end time only once the match has finished.
 */
function matchLd(m: MatchDetail, now: number) {
  const crumbs = breadcrumbLd([
    { name: "Home", path: "/" },
    { name: m.competition.name, path: `/competitions/${m.competition.id}` },
    { name: `${m.homeTeam.name} v ${m.awayTeam.name}`, path: `/matches/${m.id}` },
  ]);
  const venue = venueName(m);
  const address = venue ? venueAddress(venue) : null;
  // Abandoned: schema.org has no truthful status for it (neither scheduled nor cancelled).
  if (!venue || !address || m.status === "ABANDONED" || !Number.isFinite(Date.parse(m.kickoffAt))) return [crumbs];
  const status = m.status === "POSTPONED" ? "EventPostponed" : m.status === "CANCELLED" ? "EventCancelled" : "EventScheduled";
  const team = (t: Team) => ({ "@type": "SportsTeam", name: t.name, url: absoluteUrl(teamPath(t)) });
  return [
    {
      "@type": "SportsEvent",
      name: `${m.homeTeam.name} v ${m.awayTeam.name}`,
      description: matchSummary(m, now),
      sport: "Football",
      startDate: watIso(m.kickoffAt),
      // End time only as recorded at the final whistle, and only if it is after kick-off.
      ...(m.status === "FULL_TIME" && m.finishedAt && Date.parse(m.finishedAt) > Date.parse(m.kickoffAt) ? { endDate: watIso(m.finishedAt) } : {}),
      eventStatus: `https://schema.org/${status}`,
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      url: absoluteUrl(`/matches/${m.id}`),
      image: absoluteUrl(`/matches/${m.id}/card?format=wide`),
      location: { "@type": "Place", name: venue, address },
      homeTeam: team(m.homeTeam),
      awayTeam: team(m.awayTeam),
      performer: [team(m.homeTeam), team(m.awayTeam)],
    },
    crumbs,
  ];
}

/**
 * The team's most recent confirmed line-up as a predicted sheet. Its last match in the same
 * competition comes first (squads differ between competitions), then its latest matches anywhere.
 */
async function predictedLineup(teamId: string, beforeId: string, competitionId: string): Promise<PublicLineup | null> {
  const finished = (await getMatches({ scope: "results", teamId })).filter((m) => m.status === "FULL_TIME" && m.id !== beforeId);
  const sameComp = finished.filter((m) => m.competitionId === competitionId).slice(0, 2);
  const recent = [...sameComp, ...finished.filter((m) => !sameComp.includes(m)).slice(0, 3)];
  for (const m of recent) {
    const detail = await getPastMatch(m.id).catch(() => null);
    const sheet = detail?.lineups?.find((l) => l.teamId === teamId && !l.demo);
    if (sheet && sheet.players.some((p) => p.role === "STARTER")) return predictFrom(sheet, m.kickoffAt);
  }
  return null;
}

async function recentForm(teamId: string): Promise<FormResult[]> {
  const results = await getMatches({ scope: "results", teamId });
  return results
    .filter((m) => m.status === "FULL_TIME")
    .slice(0, 5)
    .reverse()
    .map((m) => ({ matchId: m.id, outcome: outcomeFor(m, teamId)! }));
}

export default async function MatchPage({ params, searchParams }: PageProps<"/matches/[id]">) {
  const { id } = await params;
  const tab = (await searchParams).tab;
  const prize = predictionPrizeFor(id);
  const match = await getMatch(id);
  if (!match) notFound();

  const now = await getNow();
  // Stories written about this match (reports, previews), newest first.
  const related = await storyItems((await allStories().catch(() => [])).filter((s) => s.matchId === match.id));
  const confirmed = new Set((match.lineups ?? []).map((l) => l.teamId));
  // Hours after kick-off with no result: nothing on the page may read as "coming up".
  const ahead = match.status === "SCHEDULED" && !isNoResult(match, now);
  const wantPredicted = ahead && !match.isDemo;
  const [meetings, homeForm, awayForm, standings, predHome, predAway, jerseyMap] = await Promise.all([
    getHeadToHead(match.homeTeamId, match.awayTeamId, { excludeMatchId: match.id, limit: 10 }),
    recentForm(match.homeTeamId),
    recentForm(match.awayTeamId),
    getStandings(match.competitionId),
    wantPredicted && !confirmed.has(match.homeTeamId) ? predictedLineup(match.homeTeamId, match.id, match.competitionId).catch(() => null) : null,
    wantPredicted && !confirmed.has(match.awayTeamId) ? predictedLineup(match.awayTeamId, match.id, match.competitionId).catch(() => null) : null,
    getJerseyNames([match.homeTeamId, match.awayTeamId]),
  ]);
  const predicted = [predHome, predAway].filter((l): l is PublicLineup => l !== null);
  // Crawlable links to the public profiles of players named in this match
  // (official line-ups and recorded events only; never demo or predicted sheets).
  const players = match.isDemo ? null : await getPlayerLinks();
  const named = new Map<string, { teamId: string; name: string; href: string }>();
  const addNamed = (teamId: string | undefined, name: string | null | undefined) => {
    const href = playerHref(players, teamId, name);
    if (href && name && teamId) named.set(href, { teamId, name, href });
  };
  (match.lineups ?? []).filter((l) => !l.demo && !l.predicted).forEach((l) => l.players.forEach((pl) => addNamed(l.teamId, pl.name)));
  (match.events ?? []).forEach((e) => {
    if (e.type === "OWN_GOAL") return;
    addNamed(e.teamId, e.player?.name);
    addNamed(e.teamId, e.playerIn?.name);
    addNamed(e.teamId, e.assist?.name);
  });
  const namedBySide = [match.homeTeam, match.awayTeam].map((team) => ({ team, players: [...named.values()].filter((n) => n.teamId === team.id) })).filter((g) => g.players.length > 0);

  const pre = (team: Team, form: FormResult[]): PreMatchTeam => ({
    team,
    form,
    standing: standings.find((s: StandingRow) => s.teamId === team.id),
  });

  return (
    <LiveMatchProvider initial={match} enabled={DATA_SOURCE_KIND === "live"}>
    <div className="sm:pt-4">
      {!match.isDemo && <JsonLd data={matchLd(match, now)} />}
      <h1 className="sr-only">
        {match.homeTeam.name} v {match.awayTeam.name}, {match.competition.name}
      </h1>
      <LiveMatchHero serverNow={now} />
      <LiveMatchAlerts />
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-end empty:hidden">
        <LiveSoundControls />
        <ShareMatchCard
          matchId={match.id}
          title={`${match.homeTeam.shortName} v ${match.awayTeam.shortName}`}
          finished={match.status === "FULL_TIME"}
        />
        <MatchAlertsButton
          matchId={match.id}
          status={match.status}
          home={{ id: match.homeTeam.id, name: match.homeTeam.name, shortName: match.homeTeam.shortName }}
          away={{ id: match.awayTeam.id, name: match.awayTeam.name, shortName: match.awayTeam.shortName }}
        />
      </div>
      {prize && ahead && (
        <div className="mt-3">
          <PredictionPrizeBanner prize={prize} compact />
        </div>
      )}
      {!match.isDemo &&
        [match.homeTeam, match.awayTeam]
          .filter((t) => identityOf(t.id))
          .map((t) => (
            <div key={t.id} className="mt-3">
              <FollowPrompt teamId={t.id} teamName={t.name} compact />
            </div>
          ))}
      <div className="mt-2">
        <MatchTabs
          initial={tab === "fans" || tab === "lineups" ? tab : undefined}
          tabs={[
            {
              id: "summary",
              label: "Summary",
              content: (
                <LiveSummaryPanel preMatch={{ home: pre(match.homeTeam, homeForm), away: pre(match.awayTeam, awayForm) }} serverNow={now} />
              ),
            },
            {
              id: "fans",
              label: "Fans",
              content: (
                <>
                {prize && (
                  <div className="mb-4">
                    <PredictionPrizeBanner prize={prize} />
                  </div>
                )}
                <FanZone
                  kind="match"
                  id={match.id}
                  teams={{ home: match.homeTeam, away: match.awayTeam }}
                  voteOpen={ahead}
                  live={isLive(match.status)}
                />
                </>
              ),
            },
            { id: "lineups", label: "Lineups", content: <LiveLineupsPanel predicted={predicted} jerseys={jerseyMap.byShirt} /> },
            { id: "stats", label: "Stats", content: <LiveStatsPanel /> },
            { id: "h2h", label: "H2H", content: <HeadToHeadPanel match={match} meetings={meetings} serverNow={now} /> },
            ...(related.length > 0
              ? [{
                  id: "news",
                  label: "News",
                  content: (
                    <ul className="grid gap-3 sm:grid-cols-2">
                      {related.map((n) => (
                        <li key={n.id}>
                          <NewsTile item={n} />
                        </li>
                      ))}
                    </ul>
                  ),
                }]
              : []),
          ]}
        />
      </div>
      {namedBySide.length > 0 && (
        <section aria-labelledby="match-players-h" className="mt-5 rounded-card border border-line bg-surface p-3">
          <h2 id="match-players-h" className="text-[12px] font-bold tracking-[0.02em] text-ink-muted uppercase">Player profiles</h2>
          {namedBySide.map((g) => (
            <p key={g.team.id} className="mt-1.5 text-sm">
              <span className="font-semibold">{g.team.name}:</span>{" "}
              {g.players.map((n, i) => (
                <span key={n.href}>
                  {i > 0 && ", "}
                  <Link href={n.href} className="text-brand-fg hover:underline">{n.name}</Link>
                </span>
              ))}
            </p>
          ))}
        </section>
      )}
      <div className="mt-5">
        <MediaSection filter={{ matchId: match.id }} id="match-media" title="Match photos & videos" />
      </div>
      <AdSlot />
      <DemoNotice />
      {DATA_SOURCE_KIND === "live" && <AudienceTracker matchId={match.id} />}
    </div>
    </LiveMatchProvider>
  );
}
