import { BallIcon } from "@/components/ui/icons";
import type { MatchDetail, MatchEvent } from "@/lib/types";

const SHOWN: MatchEvent["type"][] = ["GOAL", "PENALTY_GOAL", "OWN_GOAL", "YELLOW_CARD", "SECOND_YELLOW", "RED_CARD"];

/**
 * Match flow: goals and cards placed on a timeline, home above and away below.
 * Built only from recorded events (no estimated "momentum" or pressure data).
 */
export function MatchFlow({ match }: { match: MatchDetail }) {
  const half = Math.round((match.competition.halfSeconds ?? 45 * 60) / 60);
  const full = half * 2;
  const events = match.events.filter((e) => SHOWN.includes(e.type));
  if (events.length === 0) return null;
  // Own goals count for the other side, so they sit on the scoring team's row.
  const sideOf = (e: MatchEvent) => {
    const own = e.teamId === match.homeTeamId ? "home" : "away";
    return e.type === "OWN_GOAL" ? (own === "home" ? "away" : "home") : own;
  };
  const left = (e: MatchEvent) => `${Math.min(100, Math.max(0, ((Math.min(e.minute, full) + (e.addedTime ?? 0) * 0.2) / full) * 100))}%`;
  const mark = (e: MatchEvent) =>
    e.type === "YELLOW_CARD" ? (
      <span className="block h-3 w-2 rounded-[2px] bg-accent-400 ring-1 ring-black/20" />
    ) : e.type === "RED_CARD" || e.type === "SECOND_YELLOW" ? (
      <span className="block h-3 w-2 rounded-[2px] bg-live ring-1 ring-black/20" />
    ) : (
      <span className="grid size-5 place-items-center rounded-full bg-surface text-ink shadow ring-1 ring-line">
        <BallIcon size={13} />
      </span>
    );
  const row = (side: "home" | "away") => (
    <div className="relative h-6">
      {events
        .filter((e) => sideOf(e) === side)
        .map((e) => (
          <span key={e.id} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: left(e) }} title={`${e.minute}'`}>
            {mark(e)}
          </span>
        ))}
    </div>
  );
  return (
    <section aria-label="Match flow: goals and cards over time" className="rounded-card border border-line bg-surface px-3 py-2.5">
      <div className="mb-1 flex justify-between text-[11px] font-bold text-ink-muted">
        <span>{match.homeTeam.shortName}</span>
        <span>Match flow</span>
      </div>
      {row("home")}
      <div className="relative h-1.5 rounded-full bg-subtle">
        <span className="absolute top-0 h-full w-px bg-line-strong" style={{ left: "50%" }} aria-hidden="true" />
      </div>
      {row("away")}
      <div className="mt-0.5 flex justify-between text-[10px] text-ink-faint tabular-nums">
        <span>0&apos;</span>
        <span>{half}&apos;</span>
        <span>{full}&apos;</span>
      </div>
      <p className="text-right text-[11px] font-bold text-ink-muted">{match.awayTeam.shortName}</p>
      <p className="sr-only">
        {events.map((e) => `${e.minute}' ${e.type.replace(/_/g, " ").toLowerCase()} ${sideOf(e) === "home" ? match.homeTeam.name : match.awayTeam.name}`).join("; ")}
      </p>
    </section>
  );
}
