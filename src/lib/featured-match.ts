/**
 * Homepage featured-match banner. One match at a time. Chosen in the admin
 * dashboard (Admin → match → "Homepage countdown", stored in site_settings);
 * FEATURED_MATCH below is only used until that has been set once.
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

export const FEATURED_KICKER_MAX = 60;
export const FEATURED_DEFAULT_HOURS = 4;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Cleans the stored admin setting: a config, or null when switched off or unusable. */
export function parseFeaturedSetting(v: unknown): FeaturedMatchConfig | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Record<string, unknown>;
  const matchId = String(r.matchId ?? "");
  const kicker = String(r.kicker ?? "").trim().slice(0, FEATURED_KICKER_MAX);
  const storyId = String(r.storyId ?? "").trim();
  const hours = Number(r.hideAfterHours);
  if (!UUID.test(matchId)) return null;
  return {
    matchId,
    kicker: kicker || "Matchday Countdown",
    ...(/^[a-z0-9-]{1,120}$/i.test(storyId) ? { storyId } : {}),
    hideAfterHours: Number.isFinite(hours) && hours >= 1 && hours <= 48 ? hours : FEATURED_DEFAULT_HOURS,
  };
}

/** The admin setting wins once it exists; before that, the built-in FEATURED_MATCH. */
export const resolveFeatured = (setting: unknown): FeaturedMatchConfig | null =>
  setting === undefined ? FEATURED_MATCH : parseFeaturedSetting(setting);

const STATUS_HEADINGS: Partial<Record<string, string>> = {
  LIVE_FIRST_HALF: "LIVE NOW",
  LIVE_SECOND_HALF: "LIVE NOW",
  HALF_TIME: "HALF-TIME",
  FULL_TIME: "FULL-TIME RESULT",
  POSTPONED: "MATCH POSTPONED",
  CANCELLED: "MATCH CANCELLED",
  ABANDONED: "MATCH ABANDONED",
};

/**
 * Banner heading from the match's recorded status. Before kick-off it is the
 * admin's kicker ("EKSU Galacticos — Matchday Countdown"); after that the
 * status wins, keeping the kicker's team prefix ("EKSU Galacticos — FULL-TIME RESULT").
 */
export function featuredHeading(status: string, kicker: string): string {
  const state = STATUS_HEADINGS[status];
  if (!state) return kicker;
  const prefix = kicker.includes(" — ") ? kicker.split(" — ")[0].trim() : "";
  return prefix ? `${prefix} — ${state}` : state;
}
