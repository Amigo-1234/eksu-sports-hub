import { TrophyIcon } from "@/components/ui/icons";
import Link from "next/link";
import type { TeamRecord } from "@/lib/team-profile";
import type { Competition, Team } from "@/lib/types";

/**
 * The team's verified record in words and numbers, from full-time results
 * only. With no results yet it says so plainly instead of showing zeros.
 */
export function TeamRecordCard({
  team,
  record,
  sentences,
  competitions,
}: {
  team: Team;
  record: TeamRecord;
  sentences: string[];
  competitions: Competition[];
}) {
  // Up to three competitions by name; beyond that, the first two and a count.
  const shown = competitions.length > 3 ? competitions.slice(0, 2) : competitions;
  const more = competitions.length - shown.length;
  const link = (c: Competition) => (
    <Link key={c.id} href={`/competitions/${c.id}`} className="font-semibold text-ink underline decoration-line-strong underline-offset-2 hover:text-brand-fg">
      {c.name}
    </Link>
  );
  const playsIn = competitions.length > 0 && (
    <>
      {" "}
      {team.name} {more > 0 ? `have played in ${competitions.length} competitions, including` : "play in"}{" "}
      {shown.map((c, i) => (
        <span key={c.id}>
          {i > 0 && (i === shown.length - 1 && more === 0 ? " and " : ", ")}
          {link(c)}
        </span>
      ))}
      {more > 0 && ` and ${more} more`}.
    </>
  );

  return (
    <section aria-labelledby="t-record" className="rounded-card border border-line bg-surface p-4 shadow-card">
      <h2 id="t-record" className="font-display text-[20px] leading-none font-extrabold tracking-[0.01em] uppercase">
        {team.name} record
      </h2>
      {record.played === 0 ? (
        <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
          {team.name} are new to EKSU Sports Hub and have no recorded results yet.
          {playsIn} Fixtures and results will appear here as soon as they are played.
        </p>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-3 gap-1 text-center sm:grid-cols-6">
            {(
              [
                ["Played", record.played],
                ["Won", record.won],
                ["Drawn", record.drawn],
                ["Lost", record.lost],
                ["Scored", record.goalsFor],
                ["Conceded", record.goalsAgainst],
              ] as const
            ).map(([label, n]) => (
              <div key={label} className="rounded-lg bg-subtle py-2">
                <dt className="text-[10px] font-bold tracking-wide text-ink-faint uppercase">{label}</dt>
                <dd className="font-display text-[22px] leading-tight font-extrabold tabular-nums">{n}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
            {sentences.join(" ")}
            {playsIn}
          </p>
        </>
      )}
      {record.honours.length > 0 && (
        <ul className="mt-3 space-y-1.5" aria-label="Honours">
          {record.honours.map((h) => (
            <li key={h.matchId} className="flex items-center gap-2 text-sm font-semibold">
              <TrophyIcon size={16} className="shrink-0 text-accent-700" />
              <Link href={`/matches/${h.matchId}`} className="hover:text-brand-fg">
                Winners, {h.competitionName}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
