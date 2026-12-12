import Link from "next/link";
import { KickoffCountdown } from "@/components/match/KickoffCountdown";
import { TeamCrest } from "@/components/team/TeamCrest";
import type { CompetitionBrand } from "@/lib/competition-brands";
import { formatLongDate, formatTime } from "@/lib/format";
import { teamPath } from "@/lib/seo";
import type { MatchSummary, Team } from "@/lib/types";

/** The next fixture of a branded competition, with a live countdown to kick-off. */
export function NextMatchCountdown({ match, brand, serverNow }: { match: MatchSummary; brand: CompetitionBrand; serverNow: number }) {
  return (
    <section
      aria-labelledby="c-next-match"
      className="overflow-hidden rounded-card text-white shadow-card"
      style={{ background: `linear-gradient(135deg, ${brand.theme.from}, ${brand.theme.via})`, boxShadow: `inset 0 0 0 1.5px ${brand.theme.accent}` }}
    >
      <Link href={`/matches/${match.id}`} className="block px-4 py-4 sm:px-5">
        <h2 id="c-next-match" className="text-center text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: brand.theme.accent }}>
          Next match
        </h2>
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
            <TeamCrest team={match.homeTeam} size="lg" />
            <span className="line-clamp-2 text-sm font-bold">{match.homeTeam.name}</span>
          </div>
          <span className="font-display text-2xl font-extrabold" style={{ color: brand.theme.accent }}>
            VS
          </span>
          <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
            <TeamCrest team={match.awayTeam} size="lg" />
            <span className="line-clamp-2 text-sm font-bold">{match.awayTeam.name}</span>
          </div>
        </div>
        <p className="mt-3 text-center text-[13px] text-white/80">
          {formatLongDate(match.kickoffAt)} · {formatTime(match.kickoffAt)} WAT · {match.venue.name}
        </p>
        <div className="mt-3">
          <KickoffCountdown kickoffAt={match.kickoffAt} serverNow={serverNow} />
        </div>
      </Link>
    </section>
  );
}

/** Crest grid of the teams entered so far, each linking to its team page. */
export function ParticipatingTeams({ teams }: { teams: Team[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {teams.map((t) => (
        <li key={t.id}>
          <Link
            href={teamPath(t)}
            className="flex h-full min-h-28 flex-col items-center justify-center gap-2 rounded-card border border-line bg-surface px-2 py-3 text-center shadow-card hover:bg-subtle"
          >
            <TeamCrest team={t} size="lg" />
            <span className="line-clamp-2 text-[13px] font-bold">{t.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
