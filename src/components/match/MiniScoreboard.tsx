"use client";

import { useEffect, useState, type RefObject } from "react";
import { FavouriteStar } from "@/components/favourites/FavouriteStar";
import { TeamCrest } from "@/components/team/TeamCrest";
import { BackLink } from "@/components/ui/BackLink";
import { formatTime } from "@/lib/format";
import { matchWinner } from "@/lib/match";
import { isLive, showsScore } from "@/lib/status";
import type { MatchDetail } from "@/lib/types";
import { MatchStatusLabel } from "./MatchStatusLabel";

/**
 * Phones and tablets: once the scoreboard has scrolled away, a slim live copy
 * takes the place of the app header, with the tabs right below it. It covers
 * the header exactly, so nothing on the page moves.
 */
export function MiniScoreboard({ match, serverNow, hero }: { match: MatchDetail; serverNow: number; hero: RefObject<HTMLElement | null> }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = hero.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // 60px: the header's height, so the bar appears as the scoreboard's last line slides under it.
    const io = new IntersectionObserver(([e]) => setShown(!e.isIntersecting && e.boundingClientRect.top < 0), { rootMargin: "-60px 0px 0px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hero]);

  const winner = matchWinner(match);
  const scored = showsScore(match.status) && match.score;
  return (
    <div
      inert={!shown}
      className={`on-dark fixed inset-x-0 top-0 z-[45] h-[calc(var(--header-total)+1px)] transition-[transform,opacity] duration-200 lg:hidden ${
        shown ? "" : "pointer-events-none -translate-y-full opacity-0"
      }`}
    >
      <div className="mx-auto grid h-full max-w-7xl grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center px-2">
        <BackLink fallbackHref="/matches" label="Back" iconOnly tone="onDark" />
        <div className="flex items-center justify-center gap-3">
          <TeamCrest team={match.homeTeam} size="md" />
          <div className="min-w-[4.5rem] text-center">
            <p className="font-display text-2xl leading-6 font-extrabold tabular-nums">
              <span className="sr-only">{match.homeTeam.name} v {match.awayTeam.name}: </span>
              {scored ? (
                <>
                  <span className={winner === "away" ? "text-ink-muted" : ""}>{match.score!.home}</span>
                  <span className="mx-1 text-ink-faint">-</span>
                  <span className={winner === "home" ? "text-ink-muted" : ""}>{match.score!.away}</span>
                </>
              ) : match.status === "SCHEDULED" ? (
                formatTime(match.kickoffAt)
              ) : (
                "vs"
              )}
            </p>
            {(isLive(match.status) || match.status !== "SCHEDULED") && (
              <p className="text-[11px] leading-4 font-semibold">
                {match.status === "FULL_TIME" ? <span className="text-ink-muted">Finished</span> : <MatchStatusLabel match={match} serverNow={serverNow} />}
              </p>
            )}
          </div>
          <TeamCrest team={match.awayTeam} size="md" />
        </div>
        <FavouriteStar kind="match" id={match.id} name={`${match.homeTeam.name} v ${match.awayTeam.name}`} size={22} className="size-11" />
      </div>
    </div>
  );
}
