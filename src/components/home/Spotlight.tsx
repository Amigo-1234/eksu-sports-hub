"use client";

import { FavouriteStar } from "@/components/favourites/FavouriteStar";
import { LiveMinute } from "@/components/match/LiveMinute";
import { LiveDot } from "@/components/match/MatchStatusLabel";
import { useLiveScore } from "@/components/realtime/scores-context";
import { TeamCrest } from "@/components/team/TeamCrest";
import { IntentLink } from "@/components/ui/IntentLink";
import { glow } from "@/lib/colors";
import { dateKey, formatDayLabel, formatTime } from "@/lib/format";
import { matchAccessibleLabel, matchHref, matchWinner } from "@/lib/match";
import { startsIn } from "@/lib/spotlight";
import { isClockRunning, isLive } from "@/lib/status";
import type { MatchSummary, Team } from "@/lib/types";

/** Home page: the matches that matter now, as a row of scoreboards to swipe through. */
export function Spotlight({ matches, serverNow }: { matches: MatchSummary[]; serverNow: number }) {
  if (matches.length === 0) return null;
  const one = matches.length === 1;
  return (
    <section aria-label="Top matches" className="-mx-3 mb-1 sm:-mx-4">
      <ul className="scrollbar-none flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-px-3 px-3 sm:scroll-px-4 sm:px-4">
        {matches.map((m) => (
          <li key={m.id} className={`shrink-0 snap-start ${one ? "w-full max-w-xl" : "w-[87%] max-w-[23rem]"}`}>
            <Card match={m} serverNow={serverNow} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Card({ match: initial, serverNow }: { match: MatchSummary; serverNow: number }) {
  const rt = useLiveScore(initial.id);
  const match: MatchSummary = rt ? { ...initial, status: rt.status, score: rt.score, clock: rt.clock, periodStartedAt: rt.periodStartedAt, seq: rt.seq } : initial;
  const live = isLive(match.status);
  const winner = matchWinner(match);
  const scored = match.score && (live || match.status === "FULL_TIME");
  const day = formatDayLabel(dateKey(match.kickoffAt), serverNow);

  return (
    <div
      className="on-dark relative overflow-hidden rounded-3xl"
      style={{
        backgroundImage: `radial-gradient(90% 110% at 0% 45%, ${glow(match.homeTeam.colors.primary)} 0%, transparent 70%), radial-gradient(90% 110% at 100% 45%, ${glow(match.awayTeam.colors.primary)} 0%, transparent 70%)`,
      }}
    >
      <IntentLink href={matchHref(match.id)} aria-label={matchAccessibleLabel(match, serverNow)} className="block rounded-3xl px-3 pt-3.5 pb-3.5 focus-visible:-outline-offset-2">
        <span className="block truncate px-1 pr-10 text-[13px] leading-5 font-semibold text-ink" aria-hidden="true">
          {match.competition.shortName}
          <span className="font-normal text-ink-muted"> · {match.round}</span>
        </span>
        <span className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1" aria-hidden="true">
          <Side team={match.homeTeam} dim={winner === "away"} />
          <span className="flex min-w-[5.75rem] flex-col items-center">
            {scored ? (
              <span className="font-display text-[46px] leading-none font-extrabold tabular-nums">
                <span className={winner === "away" ? "text-ink-muted" : ""}>{match.score!.home}</span>
                <span className="mx-1.5 text-3xl text-ink-muted">-</span>
                <span className={winner === "home" ? "text-ink-muted" : ""}>{match.score!.away}</span>
              </span>
            ) : (
              <span className="font-display text-[38px] leading-[46px] font-extrabold tabular-nums">{formatTime(match.kickoffAt)}</span>
            )}
            <span className="mt-1.5 flex h-6 items-center gap-1.5 rounded-full bg-black/35 px-2.5 text-xs font-semibold whitespace-nowrap">
              {live ? (
                <span className="flex items-center gap-1.5 font-bold text-live">
                  <LiveDot />
                  {isClockRunning(match.status) ? (
                    <LiveMinute status={match.status} periodStartedAt={match.periodStartedAt} clock={match.clock} serverNow={serverNow} />
                  ) : (
                    "Half-time"
                  )}
                </span>
              ) : match.status === "FULL_TIME" ? (
                <span className="text-ink-muted">Finished</span>
              ) : (
                day
              )}
            </span>
          </span>
          <Side team={match.awayTeam} dim={winner === "home"} />
        </span>
        <span className="mt-3 block truncate text-center text-xs text-ink-muted" aria-hidden="true">
          {live ? "Follow live" : match.status === "FULL_TIME" ? day : startsIn(match.kickoffAt, serverNow)}
          {match.venue.id !== "tbc" && ` · ${match.venue.name}`}
        </span>
      </IntentLink>
      <FavouriteStar kind="match" id={match.id} name={`${match.homeTeam.name} v ${match.awayTeam.name}`} size={20} className="absolute top-0.5 right-1 size-11" />
    </div>
  );
}

function Side({ team, dim }: { team: Team; dim: boolean }) {
  return (
    <span className="flex min-w-0 flex-col items-center gap-2 text-center">
      <TeamCrest team={team} size="lg" className="drop-shadow-[0_4px_10px_rgb(0_0_0/0.45)]" />
      <span className={`line-clamp-2 min-h-[2.25rem] text-sm leading-[1.125rem] font-semibold ${dim ? "text-ink-muted" : "text-ink"}`}>{team.shortName}</span>
    </span>
  );
}
