/** Calendar-day helpers for day pickers. Days are campus dates, "YYYY-MM-DD", which sort as text. */

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The day if it is a real calendar date, else null ("2026-02-31" is not). */
export function validDay(d: string | undefined): string | null {
  if (!d || !DAY.test(d)) return null;
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d ? d : null;
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Consecutive days around the selected one, `reach` each way. Kept within a
 * week of today and the days that have matches, so day links do not lead
 * endlessly into empty dates. The selected day is always included.
 */
export function dayRange(selected: string, today: string, busy: string[], reach: number): string[] {
  const known = [today, ...busy].sort();
  const first = addDays(known[0], -reach);
  const last = addDays(known[known.length - 1], reach);
  const out: string[] = [];
  for (let i = -reach; i <= reach; i++) {
    const d = addDays(selected, i);
    if (i === 0 || (d >= first && d <= last)) out.push(d);
  }
  return out;
}
