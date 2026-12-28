import { getMatches, getNow, getRegisteredTeamIds, getTeams } from "@/lib/data";
import { buildPicker } from "@/lib/picker";

/*
 * GET /api/teams-data — every team a fan can follow, and each one's live, next
 * or latest match. The same public answer for everyone, so it is kept ready
 * and rebuilt at most every 30 seconds. Which teams are someone's own is
 * known only to their browser.
 */
export const dynamic = "force-static";
export const revalidate = 30;

export async function GET() {
  const now = await getNow();
  const [live, upcoming, results, teams, registered] = await Promise.all([
    getMatches({ scope: "live" }),
    getMatches({ scope: "upcoming" }),
    getMatches({ scope: "results" }),
    getTeams(),
    getRegisteredTeamIds().catch((): string[] => []),
  ]);
  return Response.json({ now, ...buildPicker([...live, ...upcoming, ...results], teams, registered) });
}
