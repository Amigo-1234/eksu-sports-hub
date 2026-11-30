import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MatchCardList, MatchesByDate } from "@/components/match/MatchList";
import { StandingsTable } from "@/components/standings/StandingsTable";
import { TopScorersCard } from "@/components/standings/TopScorersCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { getCompetition, getMatches, getNow, getStandings, getTopScorers } from "@/lib/data";
import { promotionFor } from "@/lib/competition";
import { DateStrip } from "@/components/competition/DateStrip";
import { hasBracket, KnockoutBracket } from "@/components/competition/KnockoutBracket";
import { dateKey, formatDayLabel } from "@/lib/format";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbLd } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/competitions/[id]">): Promise<Metadata> {
  const c = await getCompetition((await params).id);
  if (!c) return { title: "Competition", robots: { index: false } };
  const kind = c.format === "league" ? "league table, fixtures, results and top scorers" : "fixtures, results and draw";
  return {
    title: c.name,
    description: (c.description ? `${c.description} ` : "") + `${c.name}: ${kind} on EKSU Sports Hub.`,
    alternates: { canonical: `/competitions/${c.id}` },
  };
}

export default async function CompetitionOverview({ params, searchParams }: PageProps<"/competitions/[id]">) {
  const { id } = await params;
  const dateParam = (await searchParams).date;
  const competition = await getCompetition(id);
  if (!competition) notFound();

  const now = await getNow();
  const [live, upcoming, results, all, standings, scorers] = await Promise.all([
    getMatches({ scope: "live", competitionId: id }),
    getMatches({ scope: "upcoming", competitionId: id, limit: 4 }),
    getMatches({ scope: "results", competitionId: id }),
    getMatches({ competitionId: id }),
    getStandings(id),
    competition.format === "league" || competition.regulations ? getTopScorers(id).catch(() => []) : Promise.resolve([]),
  ]);

  const completed = results.filter((m) => m.status === "FULL_TIME");
  const goals = completed.reduce((n, m) => n + (m.score ? m.score.home + m.score.away : 0), 0);
  const base = `/competitions/${id}`;

  // Knockout: show every round that exists, latest first.
  const rounds = competition.format === "knockout" ? [...new Set(all.map((m) => m.round))].reverse() : [];

  // Matchday picker (Africa/Lagos dates with matches).
  const days = [...new Set(all.map((m) => dateKey(m.kickoffAt)))].sort();
  const selected = typeof dateParam === "string" && days.includes(dateParam) ? dateParam : null;
  const onDay = selected ? all.filter((m) => dateKey(m.kickoffAt) === selected) : [];

  return (
    <>
    <JsonLd
      data={breadcrumbLd([
        { name: "Home", path: "/" },
        { name: "Leagues", path: "/competitions" },
        { name: competition.name, path: base },
      ])}
    />
    <div className="grid gap-x-5 gap-y-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-5">
        <DateStrip base={base} days={days} selected={selected} today={dateKey(now)} />
        {selected && (
          <section aria-labelledby="c-day">
            <SectionHeader id="c-day" title={formatDayLabel(selected, now)} />
            <MatchCardList matches={onDay} serverNow={now} showCompetition={false} />
          </section>
        )}
        {!selected && (<>
        <section aria-label="About" className="rounded-card border border-line bg-surface p-3 sm:p-4">
          {competition.description && <p className="mb-3 text-sm text-ink-muted">{competition.description}</p>}
          <dl className="grid grid-cols-3 divide-x divide-line text-center">
            {[
              ["Teams", competition.teamIds.length],
              ["Played", completed.length],
              ["Goals", goals],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-[11px] font-semibold tracking-wide text-ink-faint uppercase">{k}</dt>
                <dd className="font-display text-2xl font-bold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        {live.length > 0 && (
          <section aria-labelledby="c-live">
            <SectionHeader id="c-live" title="Live now" />
            <MatchCardList matches={live} serverNow={now} showCompetition={false} />
          </section>
        )}

        {competition.format === "knockout" && hasBracket(all) && (
          <section aria-labelledby="c-bracket">
            <SectionHeader id="c-bracket" title="Bracket" />
            <KnockoutBracket matches={all} />
          </section>
        )}
        {competition.format === "knockout" ? (
          rounds.map((round) => (
            <section key={round} aria-labelledby={`r-${round}`}>
              <SectionHeader id={`r-${round}`} title={round} />
              <MatchCardList
                matches={all.filter((m) => m.round === round)}
                serverNow={now}
                showCompetition={false}
              />
            </section>
          ))
        ) : (
          <>
            <section aria-labelledby="c-next">
              <SectionHeader id="c-next" title="Next fixtures" href={`${base}/fixtures`} />
              {upcoming.length > 0 ? (
                <MatchesByDate matches={upcoming} serverNow={now} />
              ) : (
                <EmptyState compact title="No upcoming fixtures" />
              )}
            </section>
            <section aria-labelledby="c-results">
              <SectionHeader id="c-results" title="Latest results" href={`${base}/results`} />
              {results.length > 0 ? (
                <MatchesByDate matches={results.slice(0, 4)} serverNow={now} />
              ) : (
                <EmptyState compact title="No results yet" />
              )}
            </section>
          </>
        )}
        </>)}
      </div>

      {(standings.length > 0 || scorers.length > 0) && (
        <aside aria-labelledby={standings.length > 0 ? "c-table" : undefined} aria-label={standings.length > 0 ? undefined : "Top scorers"} className="min-w-0 space-y-5">
          {standings.length > 0 && (
            <div>
              <SectionHeader id="c-table" title="Table" href={`${base}/table`} linkLabel="Full table" />
              <StandingsTable
                rows={standings}
                caption={`${competition.name} standings`}
                compact
                promotionSpots={promotionFor(competition)?.spots}
              />
            </div>
          )}
          <TopScorersCard rows={scorers} competitionId={id} competitionName={competition.name} />
        </aside>
      )}
    </div>
    </>
  );
}
