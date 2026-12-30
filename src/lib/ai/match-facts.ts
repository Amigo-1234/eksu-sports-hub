import { halfTimeScore } from "@/lib/events";
import type { MatchDetail } from "@/lib/types";
import { goalsMissing, minutesUnreliable, type MatchFacts } from "./content";

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Lagos" });

/** The public record of a match as facts for a caption (campus time). */
export function matchFactsOf(m: MatchDetail, now: number): MatchFacts {
  const at = new Date(m.kickoffAt);
  const s = m.status;
  const name = (id: string) => (id === m.homeTeamId ? m.homeTeam.name : m.awayTeam.name);
  const status: MatchFacts["status"] = s === "SCHEDULED" && at.getTime() < now - 60 * 60_000 ? "NO_RESULT" : s === "SCHEDULED" || s === "FULL_TIME" || s === "POSTPONED" || s === "CANCELLED" || s === "ABANDONED" || s === "HALF_TIME" ? s : "LIVE";
  // admin_record_result writes these notes: a walkover has no goals, a typed-in result has stand-in minutes.
  const walkover = /^walkover\b/i.test(m.statusNote ?? "");
  const enteredLater = /^result entered by admin/i.test(m.statusNote ?? "");
  const facts: MatchFacts = {
    home: m.homeTeam.name,
    away: m.awayTeam.name,
    competition: m.competition.name,
    round: m.round,
    date: DAY.format(at).replace(",", ""),
    kickoff: TIME.format(at),
    venue: m.venue?.name && !/to be confirmed/i.test(m.venue.name) ? m.venue.name : null,
    status,
    // A passing or abandoned score is not a result.
    score: status === "FULL_TIME" ? m.score : null,
    goals: m.events
      .filter((e) => e.type === "GOAL" || e.type === "PENALTY_GOAL" || e.type === "OWN_GOAL")
      .sort((a, b) => a.minute - b.minute || (a.addedTime ?? 0) - (b.addedTime ?? 0))
      .map((e) => ({
        // The record keeps an own goal under the scorer's own team; it counts for the other.
        team: name(e.type === "OWN_GOAL" ? (e.teamId === m.homeTeamId ? m.awayTeamId : m.homeTeamId) : e.teamId),
        player: e.player.name?.trim() || null,
        minute: e.addedTime ? `${e.minute}+${e.addedTime}'` : `${e.minute}'`,
        own: e.type === "OWN_GOAL",
        penalty: e.type === "PENALTY_GOAL",
      })),
    walkover,
    enteredLater,
    halfTime: null,
  };
  if (status === "HALF_TIME") facts.halfTime = m.score;
  else if (status === "FULL_TIME" && m.score && !walkover && !goalsMissing(facts) && !minutesUnreliable(facts)) facts.halfTime = halfTimeScore(m);
  return facts;
}
