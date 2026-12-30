import type { Metadata } from "next";
import { MediaSection } from "@/components/media/MediaSection";
import { notFound } from "next/navigation";
import { MatchCardList, MatchesByDate } from "@/components/match/MatchList";
import { RecordNote } from "@/components/standings/RecordNote";
import { missingFromTable, tableNote } from "@/lib/missing-results";
import { StandingsTable } from "@/components/standings/StandingsTable";
import { TopScorersCard } from "@/components/standings/TopScorersCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { getCompetition, getMatches, getNow, getStandings, getTeams, getTopScorers } from "@/lib/data";
import { brandFor, VC_CUP_2026_2027_ID } from "@/lib/competition-brands";
import { NextMatchCountdown, ParticipatingTeams } from "@/components/competition/BrandedCompetition";
import { promotionFor } from "@/lib/competition";
import { groupStandings } from "@/lib/standings-views";
import { DateStrip } from "@/components/competition/DateStrip";
import { hasBracket, KnockoutBracket } from "@/components/competition/KnockoutBracket";
import { dateKey, formatDayLabel } from "@/lib/format";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbLd, competitionEventLd } from "@/lib/seo";
import { VcCupDraw } from "@/components/competition/vc-cup/VcCupDraw";
import { VcCupStories } from "@/components/competition/vc-cup/VcCupStories";

export async function generateMetadata({ params }: PageProps<"/competitions/[id]">): Promise<Metadata> {
  const c = await getCompetition((await params).id);
  if (!c) return { title: "Competition", robots: { index: false } };
  const brand = brandFor(c.id);
  if (brand) {
    return {
      title: { absolute: brand.seoTitle },
      description: brand.seoDescription,
      alternates: { canonical: `/competitions/${c.id}` },
      openGraph: { title: brand.seoTitle, description: brand.seoDescription, url: `/competitions/${c.id}` },
    };
  }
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
  const brand = brandFor(id);
  // Format not confirmed by the organisers: no table, bracket or rounds view.
  const knockout = competition.format === "knockout" && !brand?.formatPending;
  const ranked = competition.format === "league" && !brand?.formatPending;
  const [live, upcoming, results, all, standings, scorers, teams] = await Promise.all([
    getMatches({ scope: "live", competitionId: id }),
    getMatches({ scope: "upcoming", competitionId: id, limit: 4 }),
    getMatches({ scope: "results", competitionId: id }),
    getMatches({ competitionId: id }),
    ranked ? getStandings(id) : Promise.resolve([]),
    ranked || competition.regulations ? getTopScorers(id).catch(() => []) : Promise.resolve([]),
    brand ? getTeams() : Promise.resolve([]),
  ]);
  const entered = teams.filter((t) => competition.teamIds.includes(t.id)).sort((a, b) => a.name.localeCompare(b.name));

  const completed = results.filter((m) => m.status === "FULL_TIME");
  const goals = completed.reduce((n, m) => n + (m.score ? m.score.home + m.score.away : 0), 0);
  const base = `/competitions/${id}`;
  const isVcCup = id === VC_CUP_2026_2027_ID;
  // VC Cup: the draw cards already list every team; empty 0-0-0 tables only repeat them.
  const hideEmptyTables = isVcCup && completed.length === 0;
  const hasAside = (standings.length > 0 && !competition.hasGroups) || scorers.length > 0;

  // Knockout: show every round that exists, latest first.
  const rounds = knockout ? [...new Set(all.map((m) => m.round))].reverse() : [];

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
    {brand && <JsonLd data={competitionEventLd(competition, entered, all)} />}
    <div className={`grid gap-x-5 gap-y-5 ${hasAside ? "lg:grid-cols-[minmax(0,1fr)_22rem]" : ""}`}>
      <div className="min-w-0 space-y-5">
        <DateStrip base={base} days={days} selected={selected} today={dateKey(now)} />
        {selected && (
          <section aria-labelledby="c-day">
            <SectionHeader id="c-day" title={formatDayLabel(selected, now)} />
            <MatchCardList matches={onDay} serverNow={now} showCompetition={false} />
          </section>
        )}
        {!selected && (<>
        {brand && upcoming.length > 0 && live.length === 0 && (
          <NextMatchCountdown match={upcoming[0]} brand={brand} serverNow={now} />
        )}
        {!isVcCup && (
        <section aria-label="About" className="rounded-card border border-line bg-surface p-3 sm:p-4">
          {competition.description && <p className="mb-3 text-sm text-ink-muted">{competition.description}</p>}
          {brand && <p className="mb-3 text-xs text-ink-faint">Organised by the {brand.organiser}. Covered by EKSU Sports Hub.</p>}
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
        )}

        {isVcCup && <VcCupDraw teams={teams} tableHref={`${base}/table`} />}

        {live.length > 0 && (
          <section aria-labelledby="c-live">
            <SectionHeader id="c-live" title="Live now" />
            <MatchCardList matches={live} serverNow={now} showCompetition={false} />
          </section>
        )}

        {knockout && hasBracket(all) && (
          <section aria-labelledby="c-bracket">
            <SectionHeader id="c-bracket" title="Bracket" />
            <KnockoutBracket matches={all} />
          </section>
        )}
        {competition.hasGroups && standings.length > 0 ? (
          groupStandings(standings).map((g) => {
            const key = (g.name ?? "table").replace(/\W+/g, "-").toLowerCase();
            const matches = all
              .filter((m) => m.round === g.name)
              .sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt));
            const pending = brand?.pendingFixtures?.filter((f) => f.group === g.name) ?? [];
            if (hideEmptyTables && matches.length === 0 && pending.length === 0) return null;
            return (
              <section key={key} aria-labelledby={`g-${key}`} className="space-y-3">
                <SectionHeader id={`g-${key}`} title={g.name ?? "Table"} href={`${base}/table`} linkLabel="Full table" />
                {!hideEmptyTables && <StandingsTable rows={g.rows} caption={`${competition.name} ${g.name ?? ""} standings`} compact />}
                {!hideEmptyTables && <RecordNote text={tableNote(missingFromTable(g.rows, results, now))} />}
                {brand?.tableNote && <p className="px-1 text-xs text-ink-faint">{brand.tableNote}</p>}
                {matches.length > 0 && (
                  <div>
                    <h3 className="mb-2 px-1 text-[11px] font-bold tracking-[0.12em] text-ink-muted uppercase">
                      {g.name} fixtures &amp; results
                    </h3>
                    <MatchCardList matches={matches} serverNow={now} showCompetition={false} />
                  </div>
                )}
                {pending.length > 0 && (
                  <ul className="space-y-1 rounded-card border border-dashed border-line bg-surface px-3 py-2 text-sm">
                    {pending.map((f) => (
                      <li key={`${f.home}-${f.away}`} className="flex flex-wrap justify-between gap-x-3">
                        <span className="font-semibold">
                          {f.home} v {f.away}
                        </span>
                        <span className="text-ink-faint">Date, time and venue to be confirmed</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })
        ) : knockout ? (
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
        <MediaSection filter={{ competitionId: competition.id }} id="c-media" moreHref={`/media?competition=${competition.id}`} />
        {isVcCup && <VcCupStories />}
        {brand && !isVcCup && entered.length > 0 && (
          <section aria-labelledby="c-teams">
            <SectionHeader id="c-teams" title="Participating teams" href={`${base}/teams`} />
            <ParticipatingTeams teams={entered} />
          </section>
        )}
        </>)}
      </div>

      {hasAside && (
        <aside aria-labelledby={standings.length > 0 && !competition.hasGroups ? "c-table" : undefined} aria-label={standings.length > 0 && !competition.hasGroups ? undefined : "Top scorers"} className="min-w-0 space-y-5">
          {standings.length > 0 && !competition.hasGroups && (
            <div>
              <SectionHeader id="c-table" title="Table" href={`${base}/table`} linkLabel="Full table" />
              <StandingsTable
                rows={standings}
                caption={`${competition.name} standings`}
                compact
                promotionSpots={promotionFor(competition)?.spots}
              />
              <RecordNote text={tableNote(missingFromTable(standings, results, now))} href={`${base}/results`} />
            </div>
          )}
          <TopScorersCard rows={scorers} competitionId={id} competitionName={competition.name} />
        </aside>
      )}
    </div>
    </>
  );
}
