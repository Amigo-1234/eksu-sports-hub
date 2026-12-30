/**
 * Finds the team, venue or competition a written name refers to, allowing for
 * short forms and spelling slips ("Galaticos"). Pure and predictable: no AI.
 * Used by the fixture import (admin) and by questions in Search (public).
 */
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f'’.]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export interface Named {
  id: string;
  name: string;
  short_name?: string;
  code?: string;
}
export interface NameMatch {
  id: string | null;
  sure: boolean;
  /** Closest records when the name is not certain, best first. */
  near: string[];
}

const FILLER = new Set(["fc", "fa", "sc", "afc", "cf", "football", "club", "team", "the", "academy", "of", "and", "eksu", "faculty", "department"]);
const core = (s: string) => {
  const all = norm(s).split(" ").filter(Boolean);
  const kept = all.filter((w) => !FILLER.has(w));
  return kept.length ? kept : all;
};

function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}
const alike = (a: string, b: string) => (a === b ? 1 : 1 - distance(a, b) / Math.max(a.length, b.length));

/** 0–1: how well a written name fits one record. Numbers (200L, 500L) must agree. */
function fit(written: string, x: Named): number {
  const w = norm(written);
  if (!w) return 0;
  const labels = [x.name, x.short_name ?? ""].filter(Boolean);
  if (labels.some((l) => norm(l) === w)) return 1;
  if (x.code && norm(x.code) === w) return 0.97;
  const a = core(written);
  let best = 0;
  for (const l of labels) {
    const b = core(l);
    const digits = (t: string[]) => t.join(" ").match(/\d+/g)?.join() ?? "";
    if (digits(a) && digits(b) && digits(a) !== digits(b)) continue;
    if (a.join(" ") === b.join(" ")) best = Math.max(best, 0.96);
    best = Math.max(best, alike(a.join(""), b.join("")) * 0.94);
    // Every written word appears in the record's name ("Galacticos" in "EKSU Galacticos FA").
    const found = a.map((t) => Math.max(...b.map((u) => (t.length > 3 && u.length > 3 ? alike(t, u) : t === u ? 1 : 0)), 0));
    if (found.every((v) => v >= 0.75)) best = Math.max(best, (found.reduce((n, v) => n + v, 0) / found.length) * (a.length === b.length ? 0.93 : 0.88));
  }
  return best;
}

/** The record a written name refers to. Two close records, or a weak fit, are left for the admin to choose. */
export function matchName(written: string, list: Named[]): NameMatch {
  const ranked = list
    .map((x) => ({ id: x.id, s: fit(written, x) }))
    .filter((x) => x.s >= 0.5)
    .sort((a, b) => b.s - a.s);
  const [first, second] = ranked;
  const near = ranked.slice(0, 8).map((x) => x.id);
  if (!first) return { id: null, sure: false, near };
  const clear = !second || first.s - second.s >= 0.06;
  if (first.s >= 0.96 && clear) return { id: first.id, sure: true, near: [] };
  if (first.s >= 0.74 && clear) return { id: first.id, sure: false, near };
  return { id: null, sure: false, near };
}
