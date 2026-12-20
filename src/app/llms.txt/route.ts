import { getMatches, getNow, getTeam } from "@/lib/data";
import { lastAndNext, resultPhrase, fixturePhrase } from "@/components/team/TeamAtAGlance";
import { absoluteUrl, SITE_NAME, teamPath } from "@/lib/seo";
import { GALACTICOS_ID, identityOf } from "@/lib/team-identity";

/**
 * /llms.txt — a plain-text guide for AI assistants and search tools: what the
 * site is, where the key public pages are, and EKSU Galacticos' latest result
 * and next match from the official records. Only public, crawlable pages.
 */
export async function GET() {
  const [team, results, upcoming, now] = await Promise.all([
    getTeam(GALACTICOS_ID).catch(() => null),
    getMatches({ scope: "results", teamId: GALACTICOS_ID }).catch(() => []),
    getMatches({ scope: "upcoming", teamId: GALACTICOS_ID }).catch(() => []),
    getNow(),
  ]);
  const { last, next } = lastAndNext(results, upcoming, now);
  const id = identityOf(GALACTICOS_ID);
  const lines = [
    `# ${SITE_NAME}`,
    "",
    "> Live scores, fixtures, results, league tables, team and player profiles and sports news for Ekiti State University (EKSU) football, Ado-Ekiti, Nigeria. Match data is recorded by match operators during play; results and statistics come from those official records.",
    "",
    "## Key pages",
    `- [Home](${absoluteUrl("/")}): today's matches, latest results and news`,
    `- [Fixtures](${absoluteUrl("/fixtures")}) and [Results](${absoluteUrl("/results")})`,
    `- [Leagues and cups](${absoluteUrl("/competitions")})`,
    `- [Players](${absoluteUrl("/players")}): public player profiles with appearances and goals`,
    `- [News](${absoluteUrl("/news")})`,
    `- [About](${absoluteUrl("/about")}) · [Privacy](${absoluteUrl("/privacy")})`,
    "",
  ];
  if (team) {
    lines.push(
      `## ${team.name}`,
      `- Official club page: ${absoluteUrl(teamPath(team))}`,
      ...(id?.aliases.length ? [`- Also known as: ${id.aliases.join(", ")}`] : []),
      ...(id?.institution ? [`- Institution: ${id.institution.name} (${id.institution.shortName}), ${id.institution.place}`] : []),
      ...(last ? [`- Latest result: ${resultPhrase(last, team.id)}. Details: ${absoluteUrl(`/matches/${last.id}`)}`] : []),
      ...(next ? [`- Next match: ${fixturePhrase(next, team.id)}. Match centre: ${absoluteUrl(`/matches/${next.id}`)}`] : ["- Next match: none scheduled yet."]),
      `- Squad and player profiles: listed on the club page, each linking to a profile with appearances and goals.`,
      "",
    );
  }
  lines.push(`Updated from the database on each request. Times are West Africa Time (WAT).`, "");
  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=600, s-maxage=600" },
  });
}
