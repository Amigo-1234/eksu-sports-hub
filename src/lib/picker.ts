import { teamCardMatch } from "./match";
import type { MatchSummary, Team } from "./types";

/*
 * What the browser needs to show a fan's own teams (home page, Favourites):
 * every team that can be starred, grouped for the picker, and one match per team.
 */

export type PickerTeam = Pick<Team, "id" | "name" | "shortName" | "code" | "colors" | "crest">;

export interface PickerData {
  teams: PickerTeam[];
  /** Teams by competition. */
  groups: { name: string; teamIds: string[] }[];
  /** Each team's live, next or latest match (see teamCardMatch), without repeats. */
  matches: MatchSummary[];
}

const pick = (t: Team): PickerTeam => ({ id: t.id, name: t.name, shortName: t.shortName, code: t.code, colors: t.colors, crest: t.crest });

/** `registered`: teams with a current squad; they can be followed before their first public fixture. */
export function buildPicker(matches: MatchSummary[], allTeams: Team[], registered: string[]): PickerData {
  const teams = new Map<string, PickerTeam>();
  const groups = new Map<string, Set<string>>();
  for (const m of matches) {
    for (const t of [m.homeTeam, m.awayTeam]) {
      teams.set(t.id, pick(t));
      const g = groups.get(m.competition.name) ?? new Set<string>();
      g.add(t.id);
      groups.set(m.competition.name, g);
    }
  }
  const registeredOnly = new Set<string>();
  for (const t of allTeams) {
    if (!registered.includes(t.id) || teams.has(t.id) || /\(test\)/i.test(t.name)) continue;
    teams.set(t.id, pick(t));
    registeredOnly.add(t.id);
  }
  if (registeredOnly.size) groups.set("Registered teams", registeredOnly);
  return {
    teams: [...teams.values()],
    groups: [...groups].map(([name, ids]) => ({ name, teamIds: [...ids].sort((a, b) => teams.get(a)!.name.localeCompare(teams.get(b)!.name)) })),
    matches: [...new Set([...teams.keys()].map((id) => teamCardMatch(matches, id)).filter((m) => m !== undefined))],
  };
}
