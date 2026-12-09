import type { Competition } from "./types";
import type { ChipOption } from "@/components/ui/FilterChips";

/** Read a single string value from Next.js search params. */
export function param(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * "All" + one chip per competition, as shareable ?competition= links. With
 * `matches`, only competitions that have matches in view are offered, busiest
 * first (the selected one always stays).
 */
export function competitionChips(
  basePath: string,
  competitions: Competition[],
  selected: string | undefined,
  matches?: { competitionId: string }[],
): ChipOption[] {
  let list = competitions;
  if (matches) {
    const count = new Map<string, number>();
    for (const m of matches) count.set(m.competitionId, (count.get(m.competitionId) ?? 0) + 1);
    list = competitions
      .filter((c) => count.has(c.id) || c.id === selected)
      .sort((a, b) => (count.get(b.id) ?? 0) - (count.get(a.id) ?? 0) || a.shortName.localeCompare(b.shortName));
  }
  return [
    { label: "All", href: basePath, active: !selected },
    ...list.map((c) => ({
      label: c.shortName,
      href: `${basePath}?competition=${encodeURIComponent(c.id)}`,
      active: selected === c.id,
    })),
  ];
}
