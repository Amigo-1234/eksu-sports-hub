import "server-only";
import { getMatch } from "@/lib/data";
import { matchFactsOf } from "@/lib/ai/match-facts";
import { crestOf } from "@/lib/crests";
import type { Team } from "@/lib/types";
import type { GraphicMatch } from "./match-graphic";

const team = (t: Team) => ({ name: t.name, code: t.code, primary: t.colors.primary, secondary: t.colors.secondary, crest: crestOf(t) ?? null });

/** The official record a graphic may show, read fresh. Null: not public, or a demonstration match. */
export async function graphicMatch(id: string): Promise<GraphicMatch | null> {
  const m = await getMatch(id);
  if (!m || m.isDemo) return null;
  return { id: m.id, facts: matchFactsOf(m, Date.now()), home: team(m.homeTeam), away: team(m.awayTeam) };
}
