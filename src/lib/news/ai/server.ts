import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getMatch } from "@/lib/data";
import { halfTimeScore } from "@/lib/events";
import { statusLongLabel } from "@/lib/status";
import { NEWS_MEDIA_BUCKET } from "../media";
import type { AiCandidates, AiFacts, AiRequest } from "./core";

/*
 * Server side of the AI Newsroom: verified facts from official records,
 * photos from the news-media bucket. The Gemini call itself, rate limits and
 * the usage log are shared with every AI feature: src/lib/ai/gemini.ts.
 *
 * What is sent to Gemini: the chosen story photos (max 4), the editor's notes,
 * and public match facts (teams, competition, date, venue, score, recorded
 * events with player names) plus the names of linked teams/players and the
 * public list of team/competition/fixture names for link suggestions.
 * Never sent: matriculation numbers, registration records, contact details.
 */

/* ---------------------------- facts ------------------------------ */

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Lagos" });
const EVENT: Partial<Record<string, string>> = {
  GOAL: "goal", PENALTY_GOAL: "penalty goal", OWN_GOAL: "own goal", PENALTY_MISS: "missed penalty", PENALTY_SAVED: "penalty saved",
  YELLOW_CARD: "yellow card", SECOND_YELLOW: "second yellow card (sent off)", RED_CARD: "red card",
};

/** Verified facts for the prompt: public match record + names the admin linked. */
export async function loadFacts(req: AiRequest, db: SupabaseClient): Promise<AiFacts> {
  const facts: AiFacts = { today: DAY.format(new Date()), teams: [], players: [] };
  const [m, teams, comp, players] = await Promise.all([
    req.matchId ? getMatch(req.matchId).catch(() => null) : null,
    req.teamIds.length ? db.from("teams").select("name").in("id", req.teamIds) : null,
    req.competitionId ? db.from("competitions").select("name").eq("id", req.competitionId).maybeSingle() : null,
    req.playerIds.length ? db.from("players").select("display_name").in("id", req.playerIds) : null,
  ]);
  if (m) {
    const teamName = (id: string) => (id === m.homeTeamId ? m.homeTeam.name : m.awayTeam.name);
    const events = m.events
      .filter((e) => EVENT[e.type])
      .sort((a, b) => a.minute - b.minute || (a.addedTime ?? 0) - (b.addedTime ?? 0))
      .map((e) => {
        const min = e.addedTime ? `${e.minute}+${e.addedTime}'` : `${e.minute}'`;
        // Own goals count for the other side; the record keeps the player's own team.
        const forTeam = e.type === "OWN_GOAL" ? teamName(e.teamId === m.homeTeamId ? m.awayTeamId : m.homeTeamId) : teamName(e.teamId);
        const who = e.player.name ? e.player.name : "player not named in the record";
        const assist = e.assist?.name ? `, assisted by ${e.assist.name}` : "";
        return `${min} ${EVENT[e.type]} — ${who} (${e.type === "OWN_GOAL" ? `credited to ${forTeam}` : forTeam})${assist}`;
      });
    const venue = m.venue?.name && !/to be confirmed/i.test(m.venue.name) ? m.venue.name : null;
    // A half-time score can only be worked out when every goal is in the record.
    const loggedGoals = m.events.filter((e) => e.type === "GOAL" || e.type === "PENALTY_GOAL" || e.type === "OWN_GOAL").length;
    const goalsIncomplete = m.score ? loggedGoals < m.score.home + m.score.away : false;
    // Several goals all stamped 90' (or later) almost always means they were entered after the final whistle.
    const goalMinutes = m.events.filter((e) => e.type === "GOAL" || e.type === "PENALTY_GOAL" || e.type === "OWN_GOAL").map((e) => e.minute);
    const timingUnreliable = goalMinutes.length >= 2 && goalMinutes.every((min) => min >= 90);
    const started = m.status !== "SCHEDULED" && m.status !== "POSTPONED" && m.status !== "CANCELLED";
    facts.match = {
      home: m.homeTeam.name,
      away: m.awayTeam.name,
      competition: m.competition.name,
      round: m.round,
      date: DAY.format(new Date(m.kickoffAt)),
      kickoff: TIME.format(new Date(m.kickoffAt)),
      venue,
      status: m.status === "FULL_TIME" ? "Full time" : statusLongLabel(m.status),
      score: started ? m.score : null,
      halfTime: m.status === "FULL_TIME" && !goalsIncomplete && !timingUnreliable ? halfTimeScore(m) : null,
      goalsIncomplete,
      timingUnreliable,
      events,
    };
  }
  facts.teams = ((teams?.data ?? []) as { name: string }[]).map((t) => t.name);
  if (comp?.data && !m) facts.competition = (comp.data as { name: string }).name;
  facts.players = ((players?.data ?? []) as { display_name: string | null }[]).map((p) => p.display_name ?? "").filter(Boolean);
  return facts;
}

/** Public names the model may suggest linking (keys only; ids stay on the server). */
export async function loadCandidates(db: SupabaseClient): Promise<AiCandidates> {
  const from = new Date(Date.now() - 21 * 864e5).toISOString();
  const to = new Date(Date.now() + 60 * 864e5).toISOString();
  const [teams, comps, matches] = await Promise.all([
    db.from("teams").select("id, name").eq("active", true).order("name").limit(150),
    db.from("competitions").select("id, name").neq("status", "DRAFT").order("created_at", { ascending: false }).limit(20),
    db
      .from("matches")
      .select("id, scheduled_at, home:home_team_id(name), away:away_team_id(name), competition:competition_id(status)")
      .gte("scheduled_at", from)
      .lte("scheduled_at", to)
      .order("scheduled_at")
      .limit(80),
  ]);
  /* eslint-disable @typescript-eslint/no-explicit-any -- PostgREST rows mapped explicitly. */
  return {
    teams: ((teams.data ?? []) as any[]).map((t, i) => ({ key: `T${i + 1}`, id: t.id, name: t.name })),
    competitions: ((comps.data ?? []) as any[]).map((c, i) => ({ key: `C${i + 1}`, id: c.id, name: c.name })),
    matches: ((matches.data ?? []) as any[])
      .filter((r) => r.competition?.status !== "DRAFT")
      .map((r, i) => ({ key: `M${i + 1}`, id: r.id, name: `${r.home?.name} v ${r.away?.name}, ${DAY.format(new Date(r.scheduled_at))}` })),
  };
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

/** Story photos from permanent storage, as Gemini inline image parts. */
export async function loadPhotos(storage: SupabaseClient, paths: string[]) {
  const parts: { inlineData: { mimeType: string; data: string } }[] = [];
  let total = 0;
  for (const path of paths) {
    const { data, error } = await storage.storage.from(NEWS_MEDIA_BUCKET).download(path);
    if (error || !data) throw new Error("PHOTO_MISSING");
    const buf = Buffer.from(await data.arrayBuffer());
    total += buf.length;
    if (total > 14 * 1024 * 1024) throw new Error("PHOTOS_TOO_BIG");
    const mimeType = path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : "image/jpeg";
    parts.push({ inlineData: { mimeType, data: buf.toString("base64") } });
  }
  return parts;
}
