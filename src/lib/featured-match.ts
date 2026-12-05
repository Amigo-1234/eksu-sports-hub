/**
 * Homepage featured-match banner. One match at a time; set to null to hide.
 * The banner shows from now until `hideAfterHours` after kick-off (or once the
 * match is finished and that window has passed).
 */
export interface FeaturedMatchConfig {
  matchId: string;
  /** Kicker line above the teams, e.g. "EKSU Galacticos — Representing EKSU". */
  kicker: string;
  /** Optional news story id (/news/<id>) for the "Read the preview" link. */
  storyId?: string;
  hideAfterHours: number;
}

export const FEATURED_MATCH: FeaturedMatchConfig | null = {
  matchId: "0969369f-59f0-452b-ab15-e01c89b16c22", // EKSU Galacticos FC v Telu FC, NLO Cup, Sat 5 Dec 2026 16:00 WAT
  kicker: "EKSU Galacticos — Matchday Countdown",
  hideAfterHours: 4,
};

/** Whether the banner should still show at `now` for a match kicking off at `kickoffAt`. */
export function featuredMatchVisible(kickoffAt: string, now: number, hideAfterHours: number): boolean {
  return now < Date.parse(kickoffAt) + hideAfterHours * 3_600_000;
}
