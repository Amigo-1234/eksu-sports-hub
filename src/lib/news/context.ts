import "server-only";
import { getCompetitions, getMatchRefs, getTeams } from "@/lib/data";
import type { Competition, Team } from "@/lib/types";
import type { Story } from "./stories";

const VC_CUP = "d3b85d22-d8f9-4dbd-ae86-6f33d18367ae";
/** Stories published in code before stories could name their competition. */
const CODE_STORY_COMPETITION: Record<string, string> = {
  "vc-cup-2026-2027-official-group-stage-draw": VC_CUP,
  "social-sciences-first-to-join-vc-cup-2026-2027": VC_CUP,
};

export interface StoryContext {
  competition: Competition | null;
  teams: Team[];
}

/**
 * The competition and teams each story is about: what the editor chose, else
 * those of the match it is linked to. Never guessed from the text. A failure
 * only means fewer labels.
 */
export async function storyContexts(stories: Pick<Story, "id" | "matchId" | "teamIds" | "competitionId">[]): Promise<Map<string, StoryContext>> {
  try {
    const [refs, competitions, teams] = await Promise.all([
      getMatchRefs(stories.flatMap((s) => (s.matchId ? [s.matchId] : []))),
      getCompetitions(),
      getTeams(),
    ]);
    const comp = new Map(competitions.map((c) => [c.id, c]));
    const team = new Map(teams.map((t) => [t.id, t]));
    return new Map(
      stories.map((s) => {
        const ref = s.matchId ? refs.get(s.matchId) : undefined;
        const ids = s.teamIds?.length ? s.teamIds : ref ? [ref.homeTeamId, ref.awayTeamId] : [];
        return [
          s.id,
          {
            competition: comp.get(s.competitionId ?? ref?.competitionId ?? CODE_STORY_COMPETITION[s.id] ?? "") ?? null,
            teams: ids.map((i) => team.get(i)).filter((t): t is Team => !!t),
          },
        ];
      }),
    );
  } catch (e) {
    console.error("[news] story labels unavailable:", e instanceof Error ? e.message : e);
    return new Map();
  }
}

/** Short label next to the category: the competition, else a single team. */
export const contextLabel = (c: StoryContext | undefined): string | null => c?.competition?.shortName ?? (c?.teams.length === 1 ? c.teams[0].shortName : null);
