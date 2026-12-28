"use client";

import Link from "next/link";
import { useRef } from "react";
import { FavouriteStar } from "@/components/favourites/FavouriteStar";
import { MyTeamStar } from "@/components/myteams/MyTeamStar";
import { BackLink } from "@/components/ui/BackLink";
import { glow } from "@/lib/colors";
import { teamPath } from "@/lib/seo";
import { TeamCrest } from "@/components/team/TeamCrest";
import { BallIcon, MapPinIcon } from "@/components/ui/icons";
import { scorersFor } from "@/lib/events";
import { dateKey, formatDayLabel, formatLongDate, formatTime } from "@/lib/format";
import { matchWinner, type Side } from "@/lib/match";
import { isNoResult, isClockRunning, isDisrupted, isLive, showsScore, statusLongLabel } from "@/lib/status";
import type { MatchDetail, Team } from "@/lib/types";
import { LiveMinute } from "./LiveMinute";
import { MiniScoreboard } from "./MiniScoreboard";
import { HalftimeCountdown } from "./RulesClock";

function HeroTeam({ team, dim, side }: { team: Team; dim: boolean; side: Side }) {
  return (
    <div className="relative min-w-0">
      <Link href={teamPath(team)} className="group flex min-w-0 flex-col items-center gap-2 rounded-lg p-1 text-center">
        <TeamCrest team={team} size="lg" className="drop-shadow-[0_4px_10px_rgb(0_0_0/0.45)]" />
        <span className={`line-clamp-2 text-[15px] leading-tight font-semibold group-hover:underline sm:text-base ${dim ? "text-ink-muted" : "text-ink"}`}>
          <span className="sm:hidden">{team.shortName}</span>
          <span className="hidden sm:inline">{team.name}</span>
        </span>
      </Link>
      <span className={`absolute top-2.5 ${side === "home" ? "-left-1 sm:left-[calc(50%-5rem)]" : "-right-1 sm:right-[calc(50%-5rem)]"}`}>
        <MyTeamStar teamId={team.id} teamName={team.name} compact />
      </span>
    </div>
  );
}

function StatusPill({ match, serverNow }: { match: MatchDetail; serverNow: number }) {
  const { status } = match;
  if (isLive(status)) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-live/40 bg-live-soft px-2.5 py-1 text-[13px] font-bold tracking-wide text-live uppercase">
        <span className="relative inline-flex size-2" aria-hidden="true">
          <span className="absolute inset-0 rounded-full bg-live motion-safe:animate-live-pulse" />
          <span className="relative size-2 rounded-full bg-live" />
        </span>
        {isClockRunning(status) ? (
          <>
            <span className="sr-only">Live, {statusLongLabel(status)},</span>
            <LiveMinute status={status} periodStartedAt={match.periodStartedAt} clock={match.clock} serverNow={serverNow} />
          </>
        ) : (
          <>
            Half-time
            <HalftimeCountdown status={status} clock={match.clock} prefix=" · " />
          </>
        )}
      </span>
    );
  }
  if (isNoResult(match, serverNow)) {
    return (
      <span className="rounded-full bg-black/35 px-2.5 py-1 text-xs font-bold tracking-wide text-ink-muted uppercase">
        Result pending
      </span>
    );
  }
  if (isDisrupted(status)) {
    return (
      <span className="rounded-full border border-warn/40 bg-warn-soft px-2.5 py-1 text-xs font-bold tracking-wide text-warn uppercase">
        {statusLongLabel(status)}
        {status === "ABANDONED" && match.abandonedMinute ? ` · ${match.abandonedMinute}'` : ""}
      </span>
    );
  }
  if (status === "FULL_TIME") {
    return (
      <span className="text-sm font-medium text-ink-muted">
        Finished
      </span>
    );
  }
  return (
    <span className="rounded-full bg-black/35 px-2.5 py-1 text-xs font-bold tracking-wide text-ink-muted uppercase">
      {formatDayLabel(dateKey(match.kickoffAt), serverNow)}
    </span>
  );
}

function Scorers({ match, side }: { match: MatchDetail; side: Side }) {
  const lines = scorersFor(match, side);
  if (lines.length === 0) return <div />;
  return (
    <ul className={`min-w-0 space-y-0.5 text-[13px] text-ink-muted ${side === "home" ? "text-right" : "text-left"}`}>
      {lines.map((l) => (
        <li key={l.label} className="break-words">
          {l.label} <span className="tabular-nums">{l.minutes.join(", ")}</span>
        </li>
      ))}
    </ul>
  );
}

/** "FRESHERS CUP SYSTEMS TEST — Not an official result" → badge + subtitle. */
function demoLabel(round: string): { badge: string; note: string } {
  const [badge, ...rest] = round.split(/\s+[—–-]\s+/);
  const note = rest.join(" — ").trim();
  return {
    badge: badge?.trim() || "Demo",
    note: note ? note.charAt(0).toUpperCase() + note.slice(1) : "Not an official result",
  };
}

/** Match centre scoreboard: always dark, lit from each side in the two teams' colours. */
export function MatchHero({ match, serverNow }: { match: MatchDetail; serverNow: number }) {
  const hero = useRef<HTMLElement>(null);
  const winner = matchWinner(match);
  const scored = showsScore(match.status) && match.score;
  const hasGoals = match.events.some((e) => e.type === "GOAL" || e.type === "PENALTY_GOAL" || e.type === "OWN_GOAL");
  const demo = match.isDemo ? demoLabel(match.round) : null;
  const officials = match.officials ?? [];

  return (
    <>
      <section
        ref={hero}
        aria-label="Scoreboard"
        className="on-dark relative -mx-3 overflow-hidden sm:mx-0 sm:rounded-2xl"
        style={{
          backgroundImage: `radial-gradient(95% 90% at 0% 28%, ${glow(match.homeTeam.colors.primary)} 0%, transparent 72%), radial-gradient(95% 90% at 100% 28%, ${glow(match.awayTeam.colors.primary)} 0%, transparent 72%)`,
        }}
      >
        <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center px-2 pt-2">
          <BackLink fallbackHref="/matches" iconOnly tone="onDark" />
          {demo ? (
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center">
              <Link
                href={`/competitions/${match.competition.id}`}
                className="rounded-full bg-accent-400 px-2.5 py-0.5 text-[11px] font-black tracking-wider text-brand-900 uppercase hover:underline"
              >
                {demo.badge}
              </Link>
              <span className="text-xs font-semibold text-ink-muted">{demo.note}</span>
            </div>
          ) : (
            <p className="min-w-0 text-center text-[13px] leading-tight">
              <Link href={`/competitions/${match.competition.id}`} className="block truncate font-semibold text-ink hover:underline">
                {match.competition.name}
              </Link>
              <span className="text-xs text-ink-muted">{match.round}</span>
            </p>
          )}
          <FavouriteStar kind="match" id={match.id} name={`${match.homeTeam.name} v ${match.awayTeam.name}`} size={22} className="size-11" />
        </div>

        <p className="mt-3 text-center">
          <time dateTime={match.kickoffAt} className="inline-block rounded-full bg-black/35 px-3 py-1 text-xs font-semibold text-ink tabular-nums">
            {formatLongDate(match.kickoffAt)}, {formatTime(match.kickoffAt)} WAT
          </time>
        </p>

        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-1 px-3 pt-4 pb-4 sm:px-8">
          <HeroTeam team={match.homeTeam} dim={winner === "away"} side="home" />

          <div className="flex min-w-[6.5rem] flex-col items-center pt-1">
            {scored ? (
              <p
                className={`flex items-center gap-2 font-display text-[56px] leading-none font-extrabold tabular-nums sm:text-7xl ${
                  match.status === "ABANDONED" ? "text-ink-muted" : ""
                }`}
              >
                <span className="sr-only">Score: {match.homeTeam.name}</span>
                <span className={winner === "away" ? "text-ink-muted" : ""}>{match.score!.home}</span>
                <span className="text-4xl text-ink-muted" aria-hidden="true">-</span>
                <span className="sr-only">{match.awayTeam.name}</span>
                <span className={winner === "home" ? "text-ink-muted" : ""}>{match.score!.away}</span>
              </p>
            ) : (
              <p className="font-display text-[42px] leading-none font-extrabold tabular-nums sm:text-5xl">
                {isDisrupted(match.status) || isNoResult(match, serverNow) ? (
                  <span className="text-ink-muted">vs</span>
                ) : (
                  <time dateTime={match.kickoffAt}>
                    <span className="sr-only">Kick-off </span>
                    {formatTime(match.kickoffAt)}
                  </time>
                )}
              </p>
            )}
            <div className="mt-2.5">
              <StatusPill match={match} serverNow={serverNow} />
            </div>
          </div>

          <HeroTeam team={match.awayTeam} dim={winner === "home"} side="away" />
        </div>

        {hasGoals && (
          <div className="grid grid-cols-[minmax(0,1fr)_1.5rem_minmax(0,1fr)] items-start gap-2 px-4 pb-4 sm:px-8">
            <Scorers match={match} side="home" />
            <BallIcon size={15} className="mx-auto mt-0.5 text-ink-muted" />
            <Scorers match={match} side="away" />
          </div>
        )}

        <dl className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-black/25 px-4 py-2.5 text-xs text-ink-muted">
          <div className="flex min-w-0 items-center gap-1.5">
            <dt>
              <MapPinIcon size={14} />
              <span className="sr-only">Venue</span>
            </dt>
            <dd className="truncate">{match.venue.name}</dd>
          </div>
          {officials.length > 0 && (
            <div className="flex min-w-0 items-center gap-1.5">
              <dt className="text-xs font-bold">Officials</dt>
              <dd className="truncate">
                {officials
                  .map((o) => `${o.name} (${o.role === "REFEREE" ? "referee" : o.role === "FOURTH" ? "4th official" : o.role === "COMMISSIONER" ? "match commissioner" : "assistant"})`)
                  .join(" · ")}
              </dd>
            </div>
          )}
        </dl>
      </section>
      <MiniScoreboard match={match} serverNow={serverNow} hero={hero} />
    </>
  );
}
