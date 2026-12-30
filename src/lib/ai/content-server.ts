import "server-only";
import { getCompetitions, getMatch, getPlayerDirectory, getPlayerProfile, getTeams } from "@/lib/data";
import { adminDb } from "@/lib/admin/data/db";
import { getNewsPost } from "@/lib/admin/data/news";
import { matchFactsOf } from "@/lib/ai/match-facts";
import { categoryLabel } from "@/lib/media/core";
import { getMediaItem } from "@/lib/media/desk-data";
import { POSITION_NAMES } from "@/lib/players";
import { absoluteUrl } from "@/lib/seo";
import type { CaptionSource, ContentFacts, MatchFacts, SpotlightFacts } from "./content";

/*
 * Facts for the Content Studio, read from the same public records as the site.
 * Ids come from the browser; names, scores and dates never do. A match, player
 * or competition that is not public is refused, so nothing unpublished or
 * private can end up in a caption. Reads only.
 */

/** A message for the admin. */
export class ContentError extends Error {}

export async function matchFacts(id: string): Promise<MatchFacts & { teamIds: string[]; competitionId: string }> {
  const m = await getMatch(id);
  if (!m || m.isDemo) throw new ContentError("That match is not public, so nothing can be written about it yet.");
  return { ...matchFactsOf(m, Date.now()), teamIds: [m.homeTeamId, m.awayTeamId], competitionId: m.competitionId };
}

const namesOf = async (ids: string[]) => {
  if (!ids.length) return [];
  const teams = await getTeams();
  return ids.flatMap((id) => teams.find((t) => t.id === id)?.name ?? []);
};
const competitionName = async (id: string | null) => (id ? (await getCompetitions()).find((c) => c.id === id)?.name : undefined);
/** Public players only: a hidden or uncleared player is left out. */
const playerNames = async (ids: string[]) => {
  if (!ids.length) return [];
  const { byId } = await getPlayerDirectory();
  return ids.flatMap((id) => byId.get(id)?.player.name ?? []);
};

/**
 * Every registered player's name, public or not, so it can be hidden in free
 * text. Throws when the list cannot be read: then nothing is sent to Gemini.
 */
export async function registeredNames(): Promise<string[]> {
  const { db } = await adminDb();
  const out: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("players").select("display_name").order("id").range(from, from + 999);
    if (error) throw new Error(`player names: ${error.message}`);
    for (const r of data as { display_name: string | null }[]) if (r.display_name) out.push(r.display_name);
    if (data.length < 1000) return out;
  }
}

export async function captionFacts(s: CaptionSource): Promise<ContentFacts> {
  if (s.type === "match") {
    const match = await matchFacts(s.id);
    return { source: "match", title: "", text: "", video: false, match, teams: [], players: [], url: absoluteUrl(`/matches/${s.id}`), personal: false };
  }
  if (s.type === "player") {
    const p = await spotlightFacts(s.id);
    const { facts, path } = p;
    const t = facts.totals;
    const main = facts.teams[0];
    const count = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
    return {
      source: "player", title: `Player spotlight: ${facts.name}`, video: false, teams: facts.teams.map((x) => x.name), players: [facts.name], url: absoluteUrl(path), personal: true,
      text: [
        `${facts.name}${main ? `, ${main.position ? `${main.position.toLowerCase()} for ` : ""}${main.name}${main.shirt != null ? ` (number ${main.shirt})` : ""}` : ""}.`,
        t.appearances ? `On record: ${[count(t.appearances, "appearance"), t.goals && count(t.goals, "goal"), t.assists && count(t.assists, "assist")].filter(Boolean).join(", ")}.` : "",
      ].filter(Boolean).join(" "),
    };
  }
  if (s.type === "news") {
    const post = await getNewsPost(s.id);
    if (!post) throw new ContentError("That story no longer exists.");
    const live = post.status === "PUBLISHED" && post.published_at != null && Date.parse(post.published_at) <= Date.now();
    const [match, teams, players, competition] = await Promise.all([post.match_id ? matchFacts(post.match_id).catch(skip) : undefined, namesOf(post.team_ids ?? []), playerNames(post.player_ids ?? []), competitionName(post.competition_id)]);
    return {
      source: "news", title: post.title, text: [post.summary, post.body].filter(Boolean).join("\n\n"), video: false, match, competition, teams, players,
      url: live ? absoluteUrl(`/news/${post.slug}`) : null, personal: post.category === "PLAYER_SPOTLIGHT" || post.category === "INTERVIEW",
    };
  }
  const saved = s.id ? await getMediaItem(s.id) : null;
  if (s.type === "media" && !saved) throw new ContentError("That post no longer exists.");
  const d = s.type === "draft" ? s : {
    video: saved!.kind === "VIDEO", category: saved!.category, title: saved!.title, description: saved!.description, matchId: saved!.match_id, competitionId: saved!.competition_id,
    teamIds: [...new Set([...(saved!.team_id ? [saved!.team_id] : []), ...(saved!.team_ids ?? [])])], playerIds: saved!.player_ids ?? [],
  };
  const [match, teams, players, competition] = await Promise.all([d.matchId ? matchFacts(d.matchId).catch(skip) : undefined, namesOf(d.teamIds), playerNames(d.playerIds), competitionName(d.competitionId)]);
  const category = categoryLabel(d.category);
  return {
    source: "media", title: d.title, text: d.description, category: category === "Other" ? undefined : category, video: d.video, match, competition, teams, players,
    url: saved?.status === "PUBLISHED" && saved.slug ? absoluteUrl(`/media/${saved.slug}`) : null, personal: d.category === "INTERVIEW" || d.category === "PORTRAITS",
  };
}
/** A linked match that is not public is left out of the facts, not an error. */
const skip = (e: unknown) => {
  if (e instanceof ContentError) return undefined;
  throw e;
};

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });

/** Public profile and recorded numbers of one player. Never matric numbers, faculty records or screening. */
export async function spotlightFacts(playerId: string): Promise<{ facts: SpotlightFacts; path: string; teamIds: string[] }> {
  const entry = (await getPlayerDirectory()).byId.get(playerId);
  const p = entry ? await getPlayerProfile(playerId) : null;
  if (!entry || !p) throw new ContentError("This player has no public profile, so a spotlight cannot be written. A player must be cleared, in an active squad, and not hidden.");
  const [teams, comps] = await Promise.all([getTeams(), getCompetitions()]);
  const team = (id: string | null) => teams.find((t) => t.id === id)?.name;
  const goal = [...p.matches].filter((m) => m.goals > 0 && m.status === "FT" && m.homeScore != null && m.awayScore != null).sort((a, b) => Date.parse(b.kickoffAt) - Date.parse(a.kickoffAt))[0];
  return {
    path: entry.path,
    teamIds: p.teams.map((t) => t.teamId),
    facts: {
      name: p.name,
      jersey: null,
      teams: p.teams.flatMap((t) => (team(t.teamId) ? [{ name: team(t.teamId)!, shirt: t.shirtNumber, position: t.position ? (POSITION_NAMES[t.position] ?? null) : null, captain: t.captain }] : [])),
      totals: p.totals,
      competitions: p.byCompetition.flatMap((c) => {
        const name = comps.find((x) => x.id === c.competitionId)?.name;
        return name && c.appearances > 0 ? [{ name, appearances: c.appearances, goals: c.goals, assists: c.assists }] : [];
      }),
      lastGoal: goal ? { match: `${team(goal.homeTeamId) ?? "Home team"} ${goal.homeScore}–${goal.awayScore} ${team(goal.awayTeamId) ?? "Away team"}`, date: DAY.format(new Date(goal.kickoffAt)), goals: goal.goals } : null,
    },
  };
}
