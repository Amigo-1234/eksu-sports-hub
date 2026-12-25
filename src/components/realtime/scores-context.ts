"use client";

import { createContext, useContext } from "react";
import type { MatchEvent, MatchStatus, PublicClock, Score } from "@/lib/types";

/*
 * Live scores by match id. Kept apart from LiveScoresProvider so every list
 * can read it without also loading the realtime code; outside a provider
 * (results, fixtures, team pages) it is simply empty.
 */
export interface LiveScore {
  status: MatchStatus;
  score: Score;
  clock: PublicClock | null;
  periodStartedAt: string | null;
  seq: number;
  lastEvent: MatchEvent | null;
}

export const ScoresCtx = createContext<ReadonlyMap<string, LiveScore>>(new Map());

export const useLiveScore = (matchId: string): LiveScore | undefined => useContext(ScoresCtx).get(matchId);
