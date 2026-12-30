import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LeagueTable } from "@/components/standings/LeagueTable";
import { RecordNote } from "@/components/standings/RecordNote";
import { missingFromTable, tableNote } from "@/lib/missing-results";
import { groupStandings, nextFixtures, splitTable } from "@/lib/standings-views";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { brandFor } from "@/lib/competition-brands";
import { EmptyState } from "@/components/ui/EmptyState";
import { TableIcon } from "@/components/ui/icons";
import { AutoRefresh } from "@/components/ui/AutoRefresh";
import { getCompetition, getMatches, getNow, getStandings } from "@/lib/data";
import { promotionFor } from "@/lib/competition";

export async function generateMetadata({ params }: PageProps<"/competitions/[id]/table">): Promise<Metadata> {
  const c = await getCompetition((await params).id);
  if (!c) return { title: "Table", robots: { index: false } };
  return {
    title: c.hasGroups ? `${c.name} group tables` : `${c.name} table`,
    description: c.hasGroups
      ? `Group tables, points and form for ${c.name} — EKSU football on EKSU Sports Hub.`
      : `League table, points and form for ${c.name} — EKSU football on EKSU Sports Hub.`,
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
  const now = await getNow();
  const promotion = promotionFor(competition);
  const brand = brandFor(id);
  return rows.length > 0 ? (
    <>
      {/* Live table: refresh only while this competition has a match in play. */}
      {live.length > 0 && <AutoRefresh seconds={20} />}
      <div className="space-y-6">
        {groupStandings(rows).map((g) => (
          <section key={g.name ?? "table"} aria-label={g.name}>
            {g.name && <SectionHeader id={`t-${g.name.replace(/\W+/g, "-").toLowerCase()}`} title={g.name} />}
            <LeagueTable
              rows={g.rows}
              home={splitTable(g.rows, results, "home")}
              away={splitTable(g.rows, results, "away")}
              next={nextFixtures(upcoming)}
              caption={`${competition.name} ${g.name ?? ""} standings`.replace(/\s+/g, " ")}
              promotionSpots={promotion?.spots}
              promotionLabel={promotion?.label}
            />
            <RecordNote text={tableNote(missingFromTable(g.rows, results, now))} href={`/competitions/${id}/results`} />
          </section>
        ))}
      </div>
      {brand?.tableNote && <p className="mt-3 px-1 text-xs font-medium text-ink-muted">{brand.tableNote}</p>}
      <p className="mt-3 px-1 text-xs text-ink-faint">
        {live.length > 0 && !competition.hasGroups
          ? "Live: matches in progress count at their current score until full-time. Abandoned, postponed and cancelled fixtures are excluded."
          : "Only completed matches count. Abandoned, postponed and cancelled fixtures are excluded."}
      </p>
    </>
  ) : (
    <EmptyState icon={<TableIcon size={18} />} title="Table not available yet" />
  );
}
