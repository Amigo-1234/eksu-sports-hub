/**
 * Postponing several matches and giving them new dates. Pure, tested
 * (tests/league-break.test.ts). It only checks what the administrator chose:
 * no date is suggested and nothing is selected for them.
 */
import { dateKey } from "../format.ts";
import { fromWatInput } from "./time.ts";

export interface BreakMatch {
  id: string;
  at: string;
  status: "SCHEDULED" | "POSTPONED";
  round: string | null;
  home: { id: string; name: string };
  away: { id: string; name: string };
  venueId: string | null;
  /** The public reason on a postponed match. */
  note: string | null;
}
/** Any scheduled match of any competition, to find clashes. */
export interface BookedMatch {
  id: string;
  at: string;
  label: string;
  teams: string[];
  venueId: string | null;
}

/** Matches still to come, up to and including a campus day. Overdue ones are never included: they may have been played. */
export const upTo = (rows: BreakMatch[], day: string, now: number): string[] => rows.filter((m) => m.status === "SCHEDULED" && Date.parse(m.at) > now && dateKey(m.at) <= day).map((m) => m.id);

export interface DateCheck {
  iso: string | null;
  /** Stops saving. */
  error: string | null;
  /** Shown, but the administrator decides. */
  warnings: string[];
}

/** Checks the new dates against the clock, the other new dates and every scheduled match. Empty inputs are left out. */
export function checkDates(rows: BreakMatch[], inputs: Record<string, string>, booked: BookedMatch[], now: number): Record<string, DateCheck> {
  const planned = rows
    .filter((m) => inputs[m.id])
    .map((m) => ({ id: m.id, at: fromWatInput(inputs[m.id]), label: `${m.home.name} v ${m.away.name}`, teams: [m.home.id, m.away.id], names: { [m.home.id]: m.home.name, [m.away.id]: m.away.name } as Record<string, string>, venueId: m.venueId }));
  const out: Record<string, DateCheck> = {};
  for (const p of planned) {
    const error = !p.at ? "Enter a full date and time." : Date.parse(p.at) <= now ? "The new date must be in the future." : null;
    const warnings: string[] = [];
    if (p.at && !error) {
      const others: BookedMatch[] = [...planned.flatMap((x) => (x.id !== p.id && x.at ? [{ ...x, at: x.at }] : [])), ...booked.filter((b) => !planned.some((x) => x.id === b.id))];
      for (const o of others) {
        const shared = p.teams.find((t) => o.teams.includes(t));
        if (shared && dateKey(o.at) === dateKey(p.at)) warnings.push(`${p.names[shared]} has another match that day: ${o.label}.`);
        else if (p.venueId && p.venueId === o.venueId && Date.parse(o.at) === Date.parse(p.at)) warnings.push(`Same ground and time as ${o.label}.`);
      }
      const hour = Number(inputs[p.id].slice(11, 13));
      if (hour < 6 || hour > 20) warnings.push("Unusual kick-off time. Check a.m. and p.m.");
    }
    out[p.id] = { iso: p.at, error, warnings };
  }
  return out;
}
