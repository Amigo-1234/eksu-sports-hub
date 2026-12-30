import type { Metadata } from "next";
import { MediaSection } from "@/components/media/MediaSection";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { MatchCardList } from "@/components/match/MatchList";
import { TeamFollowButton } from "@/components/notifications/TeamFollowButton";
import { FollowTeamButton } from "@/components/team/FollowTeamButton";
import { RecordNote } from "@/components/standings/RecordNote";
import { missingFromTable, tableNote } from "@/lib/missing-results";
import { StandingsTable } from "@/components/standings/StandingsTable";
import { ownGroup } from "@/lib/standings-views";
import { FormGuide } from "@/components/team/FormGuide";
import { SquadList } from "@/components/team/SquadList";
import { TeamScorers } from "@/components/team/TeamScorers";
import { TeamRecordCard } from "@/components/team/TeamRecordCard";
import { JsonLd } from "@/components/seo/JsonLd";
import { NewsTile } from "@/components/news/NewsTiles";
import { allStories } from "@/lib/news/dashboard";
import { storyItems } from "@/lib/news/source";
import { TeamCrest } from "@/components/team/TeamCrest";
import { BackLink } from "@/components/ui/BackLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { getCompetitions, getMatches, getNow, getPlayerLinks, getSquad, getStandings, getTeam, getTeamFollowerCount, getTopScorers } from "@/lib/data";
import { playerHref } from "@/lib/players";
import { crestOf } from "@/lib/crests";
import { outcomeFor } from "@/lib/match";
import { absoluteUrl, breadcrumbLd, isIndexableTeam, SITE_NAME, teamPath } from "@/lib/seo";
import { recordSentences, teamRecord } from "@/lib/team-profile";
import { identityOf, teamIdForSlugAlias } from "@/lib/team-identity";
import { cleanCompetitionName, lastAndNext, TeamAtAGlance, teamIntro } from "@/components/team/TeamAtAGlance";
import { formatTime } from "@/lib/format";
import { REACH_THRESHOLD, teamReach } from "@/lib/team-reach";
import { FollowPrompt } from "@/components/team/FollowPrompt";
import { UsersIcon } from "@/components/ui/icons";

const WAT_SHORT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });

export async function generateMetadata({ params }: PageProps<"/teams/[id]">): Promise<Metadata> {
  const param = (await params).id;
  const team = await getTeam(teamIdForSlugAlias(param) ?? param);
  if (!team) return { title: "Team not found", robots: { index: false } };
  const [results, upcoming, now] = await Promise.all([
    getMatches({ scope: "results", teamId: team.id }).catch(() => []),
    getMatches({ scope: "upcoming", teamId: team.id }).catch(() => []),
    getNow(),
  ]);
  const r = teamRecord(team.id, results);
  const identity = identityOf(team.id);
  const { last, next } = lastAndNext(results, upcoming, now);
  const opp = (m: { homeTeamId: string; homeTeam: { name: string }; awayTeam: { name: string } }) => (m.homeTeamId === team.id ? m.awayTeam.name : m.homeTeam.name);
  const parts = [
    identity?.institution ? `${team.name}, ${identity.institution.name} football club.` : `${team.name}: EKSU football team profile.`,
    last && last.score
      ? `Latest: ${last.homeTeam.name} ${last.score.home}–${last.score.away} ${last.awayTeam.name} (${WAT_SHORT.format(new Date(last.kickoffAt))}).`
      : "",
    next ? `Next: v ${opp(next)}, ${WAT_SHORT.format(new Date(next.kickoffAt))} ${formatTime(next.kickoffAt)} WAT.` : "",
    r.played > 0 ? `Record ${r.won}W ${r.drawn}D ${r.lost}L.` : "",
    "Fixtures, results, players and stats.",
  ];
  const description = parts.filter(Boolean).join(" ");
  const title = `${team.name} — fixtures, results, players & latest score`;
  const crest = crestOf(team);
  return {
    title: { absolute: `${title} | ${SITE_NAME}` },
    description,
    alternates: { canonical: teamPath(team) },
    robots: isIndexableTeam(team) ? undefined : { index: false, follow: true },
    openGraph: { type: "profile", title, description, url: teamPath(team), siteName: SITE_NAME, ...(crest ? { images: [{ url: crest, alt: `${team.name} crest` }] } : {}) },
    twitter: { card: "summary", title, description },
  };
}

export default async function TeamPage({ params, searchParams }: PageProps<"/teams/[id]">) {
  const param = decodeURIComponent((await params).id);
  const team = await getTeam(teamIdForSlugAlias(param) ?? param);
  if (!team) notFound();
  // One address per team: id links, old slugs and short aliases move permanently to the readable one.
  if (param !== (team.slug ?? team.id)) permanentRedirect(teamPath(team));
  const id = team.id;

  const followers = await getTeamFollowerCount(team.id);
  const now = await getNow();
  const [competitions, live, upcoming, results, squad] = await Promise.all([
    getCompetitions(),
    getMatches({ scope: "live", teamId: id }),
    getMatches({ scope: "upcoming", teamId: id }),
    getMatches({ scope: "results", teamId: id }),
    getSquad(id).catch(() => []), // the squad list must never take the team page down
  ]);
  const players = await getPlayerLinks();
  const hrefFor = (name: string) => playerHref(players, id, name);
  const teamCompetitions = competitions.filter((c) => c.teamIds.includes(id));
  const league = teamCompetitions.find((c) => c.format === "league");
  const [standings, scorerLists, leagueResults] = await Promise.all([
    league ? getStandings(league.id).then((rows) => ownGroup(rows, id)) : Promise.resolve([]),
    // Scorers must never take the team page down either.
    Promise.all(teamCompetitions.map((c) => getTopScorers(c.id).catch(() => []))),
    league ? getMatches({ scope: "results", competitionId: league.id }).catch(() => []) : [],
  ]);
  const scorers = teamCompetitions
    .map((c, i) => ({ competitionId: c.id, competitionName: c.shortName, rows: scorerLists[i].filter((r) => r.teamId === id) }))
    .filter((g) => g.rows.length > 0);
  const row = standings.find((s) => s.teamId === id);

  const record = teamRecord(id, results);
  // Future fixtures only (a past fixture without a result is not "upcoming").
  const nextUp = upcoming.filter((m) => m.status === "SCHEDULED" && Date.parse(m.kickoffAt) > now - 3 * 3_600_000).slice(0, 3);
  // Team news: stories about one of this team's matches, or naming the team.
  const teamMatchIds = new Set([...results, ...upcoming, ...live].map((m) => m.id));
  const named = (s: { headline: string; summary: string }) => [team.name, team.shortName].some((n) => n.length > 3 && `${s.headline} ${s.summary}`.toLowerCase().includes(n.toLowerCase()));
  const news = await storyItems((await allStories().catch(() => []))
    .filter((s) => s.teamIds?.includes(team.id) || (s.matchId && teamMatchIds.has(s.matchId)) || named(s))
    .slice(0, 4));
  const completed = results.filter((m) => m.status === "FULL_TIME");
  const form = completed
    .slice(0, 5)
    .reverse()
    .map((m) => ({ matchId: m.id, outcome: outcomeFor(m, id)! }));

  const identity = identityOf(id);
  const { last: lastMatch, next: nextMatch } = lastAndNext(results, upcoming, now);
  const intro = teamIntro(team, identity, teamCompetitions, recordSentences(team.name, record)[0], lastMatch, nextMatch);
  const reach = await teamReach(id, [...new Set([...results, ...upcoming, ...live].map((m) => m.id))]);
  const showReach = reach !== null && reach >= REACH_THRESHOLD;
  const followLink = (await searchParams).follow === "1";

  // A table window around the team: two places either side.
  const idx = standings.findIndex((s) => s.teamId === id);
  const start = Math.max(0, Math.min(idx - 2, standings.length - 5));
  const window = idx >= 0 ? standings.slice(start, start + 5) : [];

  return (
    <div className="pt-2 sm:pt-4">
      <JsonLd
        data={[
          {
            "@type": "SportsTeam",
            "@id": `${absoluteUrl(teamPath(team))}#team`,
            name: team.name,
            alternateName: [...new Set([team.shortName, ...(identity?.aliases ?? [])].filter((n) => n.toLowerCase() !== team.name.toLowerCase()))],
            sport: "Football",
            url: absoluteUrl(teamPath(team)),
            logo: crestOf(team) ? absoluteUrl(crestOf(team)!) : undefined,
            description: intro.join(" "),
            location: { "@type": "Place", name: "Ekiti State University, Ado-Ekiti, Nigeria" },
            ...(identity?.institution
              ? { parentOrganization: { "@type": "CollegeOrUniversity", name: identity.institution.name, alternateName: identity.institution.shortName, url: identity.institution.url } }
              : {}),
            ...(identity?.motto ? { slogan: identity.motto } : {}),
            memberOf: teamCompetitions.map((c) => ({ "@type": "SportsOrganization", name: cleanCompetitionName(c.name), url: absoluteUrl(`/competitions/${c.id}`) })),
            athlete: squad.map((p) => ({ "@type": "Person", name: p.name, ...(hrefFor(p.name) ? { url: absoluteUrl(hrefFor(p.name)!) } : {}) })),
          },
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Leagues", path: "/competitions" },
            { name: team.name, path: teamPath(team) },
          ]),
        ]}
      />
      <BackLink fallbackHref="/competitions" />
      <section className="relative flex items-start gap-4 overflow-hidden rounded-card border border-line bg-surface p-4">
        <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: team.colors.primary }} aria-hidden="true" />
        <TeamCrest team={team} size="xl" />
        <div className="min-w-0">
          <h1 className="font-display text-[26px] leading-none font-extrabold tracking-[0.01em] uppercase sm:text-[32px]">{team.name}</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            {team.kind === "club" ? (identity?.institution ? `Football club · ${identity.institution.name}` : "Football club") : team.kind === "faculty" ? "Faculty side" : "Departmental side"} ·{" "}
            {team.category === "women" ? "Women" : "Men"}
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {teamCompetitions.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/competitions/${c.id}`}
                  className="inline-flex h-7 items-center rounded-full bg-subtle px-2.5 text-xs font-semibold text-ink-muted hover:text-brand-fg"
                >
                  {c.shortName}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <FollowTeamButton teamId={team.id} teamName={team.name} initialCount={showReach ? null : followers} />
            <TeamFollowButton teamId={team.id} teamName={team.name} />
          </div>
          {showReach && (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-ink-muted">
              <UsersIcon size={15} className="shrink-0 text-brand-fg" />
              <span>
                <strong className="text-ink tabular-nums">{reach!.toLocaleString("en-NG")}</strong> fans follow {team.name} matches on EKSU Sports Hub
              </span>
            </p>
          )}
        </div>
      </section>

      <dl className="mt-3 grid grid-cols-3 divide-x divide-line rounded-card border border-line bg-surface py-3 text-center">
        <div>
          <dt className="text-[11px] font-semibold tracking-wide text-ink-faint uppercase">Position</dt>
          <dd className="font-display text-2xl font-bold tabular-nums">{row ? row.position : "—"}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold tracking-wide text-ink-faint uppercase">Points</dt>
          <dd className="font-display text-2xl font-bold tabular-nums">{row ? row.points : "—"}</dd>
        </div>
        <div className="flex flex-col items-center">
          <dt className="text-[11px] font-semibold tracking-wide text-ink-faint uppercase">Form</dt>
          <dd className="mt-1.5">
            <FormGuide form={form} size="sm" />
          </dd>
        </div>
      </dl>

      {followLink && (
        <div className="mt-3">
          <FollowPrompt teamId={team.id} teamName={team.name} highlight />
        </div>
      )}
      <TeamAtAGlance team={team} identity={identity} intro={intro} last={lastMatch} next={nextMatch} now={now} />
      {!followLink && (
        <div className="mt-3">
          <FollowPrompt teamId={team.id} teamName={team.name} />
        </div>
      )}

      <div className="mt-5 grid gap-x-5 gap-y-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-5">
          {/* Matches first, then the players, then stats and news. */}
          {live.length > 0 && (
            <section aria-labelledby="t-live">
              <SectionHeader id="t-live" title="Playing now" />
              <MatchCardList matches={live} serverNow={now} />
            </section>
          )}
          <section aria-labelledby="t-next">
            <SectionHeader id="t-next" title={nextUp.length > 1 ? "Upcoming fixtures" : "Next fixture"} />
            {nextUp.length > 0 ? (
              <MatchCardList matches={nextUp} serverNow={now} />
            ) : (
              <EmptyState compact title="No upcoming fixture" description="The next match will appear once it is scheduled." />
            )}
          </section>
          <section aria-labelledby="t-results">
            <SectionHeader id="t-results" title="Recent results" />
            {results.length > 0 ? (
              <MatchCardList matches={results.slice(0, 6)} serverNow={now} />
            ) : (
              <EmptyState compact title="No results yet" />
            )}
          </section>
          <section aria-labelledby="t-squad">
            <SectionHeader id="t-squad" title="Squad" />
            {squad.length > 0 ? (
              <SquadList players={squad} accent={team.colors.primary} hrefFor={hrefFor} />
            ) : (
              <EmptyState compact title="Squad details coming soon" description="Players will appear here once the team's squad has been confirmed." />
            )}
          </section>
          <section aria-labelledby="t-scorers">
            <SectionHeader id="t-scorers" title="Goal scorers" />
            {scorers.length > 0 ? (
              <TeamScorers groups={scorers} squad={squad} accent={team.colors.primary} hrefFor={hrefFor} />
            ) : (
              <EmptyState compact title="No goals yet" description="Players who score for this team will be listed here." />
            )}
          </section>
          <MediaSection filter={{ teamId: team.id }} id="t-media" moreHref={`/media?team=${team.id}`} />
          <TeamRecordCard team={team} record={record} sentences={recordSentences(team.name, record)} competitions={teamCompetitions} />
          {news.length > 0 && (
            <section aria-labelledby="t-news">
              <SectionHeader id="t-news" title="Team news" href="/news" linkLabel="All news" />
              <ul className="grid gap-3 sm:grid-cols-2">
                {news.map((n) => (
                  <li key={n.id}>
                    <NewsTile item={n} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        {league && window.length > 0 && (
          <aside aria-labelledby="t-table" className="min-w-0">
            <SectionHeader id="t-table" title={window[0]?.group ?? "Table"} href={`/competitions/${league.id}/table`} linkLabel="Full table" />
            <StandingsTable rows={window} caption={`${league.name} — around ${team.name}`} highlightTeamIds={[id]} compact />
            <RecordNote text={tableNote(missingFromTable(standings, leagueResults, now))} href={`/competitions/${league.id}/results`} />
          </aside>
        )}
      </div>
    </div>
  );
}
