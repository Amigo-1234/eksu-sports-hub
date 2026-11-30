import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FormGuide } from "@/components/team/FormGuide";
import { TeamCrest } from "@/components/team/TeamCrest";
import { EmptyState } from "@/components/ui/EmptyState";
import { getCompetition, getMatches, getTeams } from "@/lib/data";
import { outcomeFor } from "@/lib/match";
import { teamPath } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/competitions/[id]/teams">): Promise<Metadata> {
  const c = await getCompetition((await params).id);
  if (!c) return { title: "Teams", robots: { index: false } };
  return {
    title: `${c.name} teams`,
    description: `Every team in ${c.name}, with recent form and links to each team's profile, fixtures and squad.`,
    alternates: { canonical: `/competitions/${c.id}/teams` },
  };
}

/** All teams entered in the competition, with their form in it (finished matches only). */
export default async function CompetitionTeams({ params }: PageProps<"/competitions/[id]/teams">) {
  const { id } = await params;
  const competition = await getCompetition(id);
  if (!competition) notFound();
  const [teams, results] = await Promise.all([getTeams(), getMatches({ scope: "results", competitionId: id })]);
  const entered = teams.filter((t) => competition.teamIds.includes(t.id)).sort((a, b) => a.name.localeCompare(b.name));
  if (entered.length === 0) return <EmptyState title="No teams entered yet" />;
  const done = results.filter((m) => m.status === "FULL_TIME");
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {entered.map((t) => {
        const mine = done.filter((m) => m.homeTeamId === t.id || m.awayTeamId === t.id);
        const form = mine.slice(0, 5).reverse().map((m) => ({ matchId: m.id, outcome: outcomeFor(m, t.id)! }));
        return (
          <li key={t.id}>
            <Link href={teamPath(t)} className="flex min-h-16 items-center gap-3 rounded-card border border-line bg-surface px-3 py-2 shadow-card hover:bg-subtle">
              <TeamCrest team={t} size="md" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{t.name}</span>
                <span className="block text-xs text-ink-muted">{mine.length === 0 ? "No results yet" : `${mine.length} played`}</span>
              </span>
              {form.length > 0 && <FormGuide form={form} size="sm" />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
