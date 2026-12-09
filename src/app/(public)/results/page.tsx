import { DateStrip } from "@/components/competition/DateStrip";
import { dateKey } from "@/lib/format";
import type { Metadata } from "next";
import { MatchesByDate } from "@/components/match/MatchList";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterChips } from "@/components/ui/FilterChips";
import { PageHeader } from "@/components/ui/PageHeader";
import { LinkTabs } from "@/components/ui/LinkTabs";
import { ResultsIcon } from "@/components/ui/icons";
import { getCompetitions, getMatches, getNow } from "@/lib/data";
import { competitionChips, param } from "@/lib/filters";

export const metadata: Metadata = {
  title: "Results",
  description: "Latest EKSU football results and scores from every Ekiti State University league, cup and friendly.",
  alternates: { canonical: "/results" },
};

export default async function ResultsPage({ searchParams }: PageProps<"/results">) {
  const sp = await searchParams;
  const competitionParam = param(sp.competition);
  const dateParam = param(sp.date);
  const now = await getNow();
  const competitions = await getCompetitions();
  const selected = competitions.find((c) => c.id === competitionParam);
  const allResults = await getMatches({ scope: "results", competitionId: selected?.id });
  const chipMatches = selected ? await getMatches({ scope: "results" }) : allResults;
  // Matchday picker: Africa/Lagos dates with matches; ?date= narrows the list to that day.
  const days = [...new Set(allResults.map((m) => dateKey(m.kickoffAt)))].sort((a, b) => b.localeCompare(a));
  const day = dateParam && days.includes(dateParam) ? dateParam : null;
  const results = day ? allResults.filter((m) => dateKey(m.kickoffAt) === day) : allResults;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Results" subtitle="Completed matches, most recent first" />
      <div className="mb-3">
        <LinkTabs label="Matches" tabs={[{ href: "/fixtures", label: "Fixtures" }, { href: "/results", label: "Results" }]} />
      </div>
      <FilterChips label="Filter by competition" options={competitionChips("/results", competitions, selected?.id, chipMatches)} />
      <div className="mt-3">
        <DateStrip base="/results" days={days.slice(0, 30)} selected={day} today={dateKey(now)} extra={selected ? `competition=${selected.id}` : ""} />
      </div>
      <div className="mt-3">
        {results.length > 0 ? (
          <MatchesByDate matches={results} serverNow={now} />
        ) : (
          <EmptyState
            icon={<ResultsIcon size={18} />}
            title="No results yet"
            description={
              selected
                ? `No ${selected.name} matches have finished yet.`
                : "Completed matches will appear here after full-time."
            }
            action={selected ? { href: "/results", label: "Show all competitions" } : { href: "/fixtures", label: "See upcoming fixtures" }}
          />
        )}
      </div>
    </div>
  );
}
