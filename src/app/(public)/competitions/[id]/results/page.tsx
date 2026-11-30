import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MatchesByDate } from "@/components/match/MatchList";
import { EmptyState } from "@/components/ui/EmptyState";
import { ResultsIcon } from "@/components/ui/icons";
import { getCompetition, getMatches, getNow } from "@/lib/data";

export async function generateMetadata({ params }: PageProps<"/competitions/[id]/results">): Promise<Metadata> {
  const c = await getCompetition((await params).id);
  if (!c) return { title: "Results", robots: { index: false } };
  return {
    title: `${c.name} results`,
    description: `All results and scores for ${c.name} — EKSU football on EKSU Sports Hub.`,
    alternates: { canonical: `/competitions/${c.id}/results` },
  };
}

export default async function CompetitionResults({ params }: PageProps<"/competitions/[id]/results">) {
  const { id } = await params;
  const competition = await getCompetition(id);
  if (!competition) notFound();
  const now = await getNow();
  const matches = await getMatches({ scope: "results", competitionId: id });

  return matches.length > 0 ? (
    <MatchesByDate matches={matches} serverNow={now} />
  ) : (
    <EmptyState
      icon={<ResultsIcon size={18} />}
      title="No results yet"
      description={`No ${competition.name} matches have finished yet.`}
      action={{ href: `/competitions/${id}/fixtures`, label: "See fixtures" }}
    />
  );
}
