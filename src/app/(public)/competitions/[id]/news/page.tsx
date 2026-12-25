import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NewsTile } from "@/components/news/NewsTiles";
import { EmptyState } from "@/components/ui/EmptyState";
import { getCompetition, getMatches } from "@/lib/data";
import { allStories } from "@/lib/news/dashboard";
import { storyItems } from "@/lib/news/source";

export async function generateMetadata({ params }: PageProps<"/competitions/[id]/news">): Promise<Metadata> {
  const c = await getCompetition((await params).id);
  if (!c) return { title: "News", robots: { index: false } };
  return {
    title: `${c.name} news`,
    description: `Match reports and news from ${c.name} on EKSU Sports Hub.`,
    alternates: { canonical: `/competitions/${c.id}/news` },
  };
}

/** Stories about this competition: linked to one of its matches, or naming it. */
export default async function CompetitionNews({ params }: PageProps<"/competitions/[id]/news">) {
  const { id } = await params;
  const competition = await getCompetition(id);
  if (!competition) notFound();
  const [matches, stories] = await Promise.all([getMatches({ competitionId: id }), allStories().catch(() => [])]);
  const ids = new Set(matches.map((m) => m.id));
  const names = [competition.name, competition.shortName].filter((n) => n.length > 5).map((n) => n.toLowerCase());
  const items = await storyItems(
    stories.filter((s) => s.competitionId === id || (s.matchId && ids.has(s.matchId)) || names.some((n) => `${s.headline} ${s.summary}`.toLowerCase().includes(n))),
  );
  if (items.length === 0) return <EmptyState title="No news yet" description="Match reports for this competition will appear here." />;
  return (
    <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
      {items.map((n) => (
        <li key={n.id}>
          <NewsTile item={n} />
        </li>
      ))}
    </ul>
  );
}
