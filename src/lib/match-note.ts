/**
 * What an official match note says about how the record was made. Pure, tested
 * (tests/graphics.test.ts). Organisers often report only a score, and the note
 * says so: that is a known gap, not a mistake to chase.
 */
export interface NoteMeaning {
  /** Awarded, not played: no goals or line-ups exist. */
  walkover: boolean;
  /** Entered from a report, not run on the live console: line-ups are optional. */
  reported: boolean;
  /** The source did not name the scorers. */
  scorersUnknown: boolean;
  /** Goal minutes are stand-ins. */
  minutesUnknown: boolean;
}
const NOT = "(?:not|never|n't)(?: been)? (?:known|yet known|recorded|reported|given|named|supplied)";

export function readNote(note: string | null | undefined): NoteMeaning {
  const n = note ?? "";
  // One sentence at a time, so "Assists: … Substitutions not recorded" says nothing about scorers.
  const says = (what: RegExp) => n.split(/[.;](?:\s|$)/).some((s) => what.test(s) && new RegExp(NOT, "i").test(s));
  const resultOnly = /^result only\b/i.test(n);
  const admin = /^result entered by admin\b/i.test(n);
  return {
    walkover: /^walkover\b/i.test(n),
    reported: resultOnly || admin || /\b(?:entered (?:from|after)|final score (?:confirmed|reported)|result (?:reported|from))\b/i.test(n),
    scorersUnknown: says(/\bscorers?\b/i),
    minutesUnknown: resultOnly || admin || says(/\b(?:goal )?(?:minutes?|times)\b/i),
  };
}
