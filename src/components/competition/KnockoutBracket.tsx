import Link from "next/link";
import { TeamCrest } from "@/components/team/TeamCrest";
import { matchHref, matchWinner } from "@/lib/match";
import type { MatchSummary } from "@/lib/types";

/** Bracket order of a round label, or null when it is not a knockout stage. */
export function stageOrder(round: string): number | null {
  const r = round.trim().toLowerCase();
  const of = r.match(/round of (\d+)|last (\d+)/);
  if (of) return 100 - Number(of[1] ?? of[2]);
  if (/quarter/.test(r)) return 96;
  if (/semi/.test(r)) return 98;
  if (/third|3rd/.test(r)) return 99;
  if (/^(grand )?final$/.test(r)) return 100;
  return null;
}

/** True when the matches form a bracket (two or more recognised knockout stages). */
export function hasBracket(matches: MatchSummary[]): boolean {
  return new Set(matches.map((m) => stageOrder(m.round)).filter((o) => o !== null)).size >= 2;
}

/**
 * Knockout bracket: one column per stage (earliest left), each tie with both
 * teams, the score once played and the winner in bold. Horizontally
 * scrollable on phones. Only real fixtures: no projected winners.
 */
export function KnockoutBracket({ matches }: { matches: MatchSummary[] }) {
  const stages = [...new Set(matches.map((m) => m.round))]
    .filter((r) => stageOrder(r) !== null)
    .sort((a, b) => stageOrder(a)! - stageOrder(b)!);
  return (
    <section aria-label="Knockout bracket" className="max-w-full overflow-x-auto pb-1 [scrollbar-width:thin]">
      <ol className="flex min-w-max gap-3">
        {stages.map((stage) => (
          <li key={stage} className="w-56 shrink-0">
            <h3 className="mb-2 text-xs font-extrabold tracking-wide text-ink-muted uppercase">{stage}</h3>
            <ul className="flex flex-col justify-around gap-2">
              {matches
                .filter((m) => m.round === stage)
                .sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt))
                .map((m) => {
                  const w = matchWinner(m);
                  const row = (side: "home" | "away") => {
                    const team = side === "home" ? m.homeTeam : m.awayTeam;
                    const won = w === side;
                    return (
                      <span className="flex items-center gap-2 px-2.5 py-1.5">
                        <TeamCrest team={team} size="xs" />
                        <span className={`min-w-0 flex-1 truncate text-sm ${won ? "font-extrabold" : w && w !== "draw" ? "text-ink-muted" : "font-semibold"}`}>{team.shortName}</span>
                        <span className="font-display text-base font-extrabold tabular-nums">{m.score ? m.score[side] : ""}</span>
                      </span>
                    );
                  };
                  return (
                    <li key={m.id}>
                      <Link href={matchHref(m.id)} className="block divide-y divide-line rounded-lg border border-line bg-surface shadow-card hover:bg-subtle">
                        {row("home")}
                        {row("away")}
                      </Link>
                    </li>
                  );
                })}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
