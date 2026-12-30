import type { NavIconName } from "@/components/admin/nav";

export interface SearchItem {
  href: string;
  label: string;
  detail?: string;
}
export interface SearchGroup {
  title: string;
  icon: NavIconName;
  items: SearchItem[];
}

export const SEARCH_MIN = 2;

/** Plain words only: characters with a meaning in PostgREST filters or LIKE patterns are dropped. */
export function searchTerm(raw: string | null | undefined): string {
  return (raw ?? "")
    .normalize("NFC")
    .replace(/[%_*\\,()"'`:;<>{}[\]|&]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

/** "Law v Science" → both sides; one name otherwise. */
export function fixtureSides(term: string): string[] {
  const sides = term.split(/\s+(?:v|vs|versus|and|-)\.?\s+/i).map((s) => s.trim()).filter((s) => s.length >= SEARCH_MIN);
  return sides.length ? sides.slice(0, 2) : [];
}
