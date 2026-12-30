import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecordNote } from "@/components/standings/RecordNote";
import { AutoRefresh } from "@/components/ui/AutoRefresh";
import { EmptyState } from "@/components/ui/EmptyState";
import { BallIcon } from "@/components/ui/icons";
import Link from "next/link";
import { getCompetition, getMatches, getNow, getPlayerLinks, getTopAssists, getTopScorers, getUnnamedGoals } from "@/lib/data";
import { missingResults, scorersNote } from "@/lib/missing-results";
import { playerHref } from "@/lib/players";

export async function generateMetadata({ params }: PageProps<"/competitions/[id]/scorers">): Promise<Metadata> {
  const c = await getCompetition((await params).id);
  if (!c) return { title: "Top scorers", robots: { index: false } };
  return {
    title: `${c.name} top scorers`,
    description: `Top scorers and Golden Boot race for ${c.name} — EKSU football on EKSU Sports Hub.`,
    alternates: { canonical: `/competitions/${c.id}/scorers` },
  };
}

/** Goals + penalties by named players across the competition's live and finished matches. */
export default async function CompetitionScorers({ params }: PageProps<"/competitions/[id]/scorers">) {
  const { id } = await params;
  const competition = await getCompetition(id);
  if (!competition) notFound();
  const [rows, assists, players, live, results, unnamed, now] = await Promise.all([
    getTopScorers(id),
    getTopAssists(id),
    getPlayerLinks(),
    getMatches({ scope: "live", competitionId: id }).catch(() => []),
    getMatches({ scope: "results", competitionId: id }).catch(() => []),
    getUnnamedGoals(id),
    getNow(),
  ]);
  const leaders = rows.filter((r) => r.rank === 1);

  return (
    <>
      {/* Goals only change while a match is in play: refresh then, not around the clock. */}
      {live.length > 0 && <AutoRefresh seconds={30} />}
      {rows.length === 0 ? (
        <EmptyState icon={<BallIcon size={18} />} title="No goals yet" description="The top scorers appear here as goals are recorded." />
      ) : (
        <div className="max-w-3xl overflow-hidden rounded-card border border-line bg-surface">
          {leaders.length > 1 && (
            <p className="border-b border-line bg-subtle/70 px-3 py-2 text-xs font-bold text-ink-muted">
              Joint leaders on {leaders[0].goals} goal{leaders[0].goals === 1 ? "" : "s"}
            </p>
          )}
          <table className="w-full text-sm">
            <caption className="sr-only">{competition.name} top scorers</caption>
            <thead>
              <tr className="border-b border-line text-left text-[11px] font-bold tracking-wide text-ink-faint uppercase">
                <th scope="col" className="w-10 px-3 py-2 text-center">#</th>
                <th scope="col" className="px-2 py-2">Player</th>
                <th scope="col" className="px-2 py-2">Team</th>
                <th scope="col" className="w-14 px-3 py-2 text-right">Goals</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r, i) => {
                const tied = rows.filter((x) => x.rank === r.rank).length > 1;
                return (
                  <tr key={`${r.teamId}-${r.playerName}-${i}`} className="hover:bg-subtle/60">
                    <td className="px-2 py-2 text-center">
                      <span
                        className={`inline-grid h-6 min-w-6 place-items-center rounded px-1 text-[12px] font-bold tabular-nums ${
                          r.rank === 1 ? "bg-accent-400 text-brand-900" : "text-ink-muted"
                        }`}
                      >
                        {tied ? `=${r.rank}` : r.rank}
                      </span>
                    </td>
                    <td className="px-2 py-2 font-semibold">
                      {playerHref(players, r.teamId, r.playerName) ? (
                        <Link href={playerHref(players, r.teamId, r.playerName)!} className="hover:text-brand-fg hover:underline">{r.playerName}</Link>
                      ) : (
                        (r.playerName ?? "Unnamed player")
                      )}
                    </td>
                    <td className="px-2 py-2 text-ink-muted">{r.teamShortName}</td>
                    <td className="px-3 py-2 text-right font-display text-[18px] font-extrabold tabular-nums">{r.goals}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <RecordNote text={scorersNote(missingResults(results, now), unnamed)} href={`/competitions/${id}/results`} />
      <p className="mt-3 px-1 text-xs text-ink-faint">
        Goals and penalties by named players in live and completed matches. Own goals are not counted. Updates about every 30 seconds.
      </p>
      {assists.length > 0 && (
        <section aria-labelledby="assists-h" className="mt-6 max-w-3xl overflow-hidden rounded-card border border-line bg-surface">
          <h2 id="assists-h" className="border-b border-line bg-subtle/70 px-3 py-2 text-[12px] font-bold tracking-[0.02em] uppercase">Assists</h2>
          <ol className="divide-y divide-line">
            {assists.map((a, i) => (
              <li key={`${a.playerName}-${i}`} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="w-6 text-center font-bold text-ink-muted tabular-nums">{assists.filter((x) => x.rank === a.rank).length > 1 ? `=${a.rank}` : a.rank}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{a.playerName ?? "Unnamed player"}</span>
                <span className="text-ink-muted">{a.teamShortName}</span>
                <span className="w-10 text-right font-display text-lg font-extrabold tabular-nums">{a.assists}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}
