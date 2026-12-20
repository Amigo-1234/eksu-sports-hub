/** VC Cup 2026 kick-off, as announced by the Students' Union (poster/opening video). */
export const VC_CUP_KICKOFF = {
  iso: "2026-12-15T09:00:00Z", // 10:00 WAT
  date: "Tuesday 15 December 2026",
  time: "10:00 AM (WAT)",
  venue: "University Field, EKSU",
  /** The Students' Union postponed the opening (Dec 2026). Set to false and update the date above once a new one is announced. */
  postponed: true as boolean,
} as const;

export const VC_CUP_POSTPONED_LINE = "Postponed · new date to be announced";
