import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LeagueTable } from "@/components/standings/LeagueTable";
import { nextFixtures, splitTable } from "@/lib/standings-views";
import { EmptyState } from "@/components/ui/EmptyState";
import { TableIcon } from "@/components/ui/icons";
import { AutoRefresh } from "@/components/ui/AutoRefresh";
import { getCompetition, getMatches, getStandings } from "@/lib/data";
import { promotionFor } from "@/lib/competition";

export async function generateMetadata({ params }: PageProps<"/competitions/[id]/table">): Promise<Metadata> {
  const c = await getCompetition((await params).id);
  if (!c) return { title: "Table", robots: { index: false } };
  return {
    title: `${c.name} table`,
    description: `League table, points and form for ${c.name} — EKSU football on EKSU Sports Hub.`,
    alternates: { canonical: `/competitions/${c.id}/table` },
  };
}

export default async function CompetitionTable({ params }: PageProps<"/competitions/[id]/table">) {
  const { id } = await params;
  const competition = await getCompetition(id);
  if (!competition) notFound();

  if (competition.format !== "league") {
    return (
      <EmptyState
        icon={<TableIcon size={18} />}
        title="No table for this competition"
        description="This is a knockout competition — follow progress round by round on the overview."
        action={{ href: `/competitions/${id}`, label: "View rounds" }}
      />
    );
  }

  const [rows, live, results, upcoming] = await Promise.all([
    getStandings(id),
    getMatches({ scope: "live", competitionId: id }),
    getMatches({ scope: "results", competitionId: id }).catch(() => []),
    getMatches({ scope: "upcoming", competitionId: id }).catch(() => []),
  ]);
  const promotion = promotionFor(competition);
  return rows.length > 0 ? (
    <>
      {/* Live table: refresh only while this competition has a match in play. */}
      {live.length > 0 && <AutoRefresh seconds={20} />}
      <LeagueTable
        rows={rows}
        home={splitTable(rows, results, "home")}
        away={splitTable(rows, results, "away")}
        next={nextFixtures(upcoming)}
        caption={`${competition.name} standings`}
        promotionSpots={promotion?.spots}
        promotionLabel={promotion?.label}
      />
      <p className="mt-3 px-1 text-xs text-ink-faint">
        {live.length > 0
          ? "Live: matches in progress count at their current score until full-time. Abandoned, postponed and cancelled fixtures are excluded."
          : "Only completed matches count. Abandoned, postponed and cancelled fixtures are excluded."}
      </p>
    </>
  ) : (
    <EmptyState icon={<TableIcon size={18} />} title="Table not available yet" />
  );
}
