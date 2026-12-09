import { DateStrip } from "@/components/competition/DateStrip";
import { dateKey } from "@/lib/format";
import type { Metadata } from "next";
import { MatchesByDate } from "@/components/match/MatchList";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterChips } from "@/components/ui/FilterChips";
import { PageHeader } from "@/components/ui/PageHeader";
import { LinkTabs } from "@/components/ui/LinkTabs";
import { CalendarIcon } from "@/components/ui/icons";
import { getCompetitions, getMatches, getNow } from "@/lib/data";
import { competitionChips, param } from "@/lib/filters";

export const metadata: Metadata = {
  title: "Fixtures",
  description: "Upcoming EKSU football fixtures: dates, kick-off times and venues for every Ekiti State University league, cup and friendly.",
  alternates: { canonical: "/fixtures" },
};

export default async function FixturesPage({ searchParams }: PageProps<"/fixtures">) {
  const sp = await searchParams;
  const competitionParam = param(sp.competition);
  const dateParam = param(sp.date);
  const now = await getNow();
  const competitions = await getCompetitions();
  const selected = competitions.find((c) => c.id === competitionParam);
  const allFixtures = await getMatches({ scope: "upcoming", competitionId: selected?.id });
  const chipMatches = selected ? await getMatches({ scope: "upcoming" }) : allFixtures;
  // Matchday picker: Africa/Lagos dates with matches; ?date= narrows the list to that day.
  const days = [...new Set(allFixtures.map((m) => dateKey(m.kickoffAt)))].sort(undefined);
  const day = dateParam && days.includes(dateParam) ? dateParam : null;
  const fixtures = day ? allFixtures.filter((m) => dateKey(m.kickoffAt) === day) : allFixtures;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Fixtures" subtitle="Upcoming matches · times in WAT" />
      <div className="mb-3">
        <LinkTabs label="Matches" tabs={[{ href: "/fixtures", label: "Fixtures" }, { href: "/results", label: "Results" }]} />
      </div>
      <FilterChips label="Filter by competition" options={competitionChips("/fixtures", competitions, selected?.id, chipMatches)} />
      <div className="mt-3">
        <DateStrip base="/fixtures" days={days.slice(0, 30)} selected={day} today={dateKey(now)} extra={selected ? `competition=${selected.id}` : ""} />
      </div>
      <div className="mt-3">
        {fixtures.length > 0 ? (
          <MatchesByDate matches={fixtures} serverNow={now} />
        ) : (
          <EmptyState
            icon={<CalendarIcon size={18} />}
            title="No upcoming fixtures"
            description={
              selected
                ? `Nothing scheduled for the ${selected.name} yet.`
                : "No matches are scheduled yet. Check back soon."
            }
            action={selected ? { href: "/fixtures", label: "Show all competitions" } : { href: "/results", label: "See recent results" }}
          />
        )}
      </div>
    </div>
  );
}
