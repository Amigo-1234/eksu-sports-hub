import type { PublicLineup } from "./types";

/**
 * A predicted team sheet: the team's last confirmed line-up, reset to the
 * kick-off state (same starters and bench, no goals, cards or substitutions).
 * Always marked predicted — never shown as official.
 */
export function predictFrom(last: PublicLineup, matchDate: string): PublicLineup {
  return {
    teamId: last.teamId,
    formation: last.formation,
    predicted: true,
    predictedFrom: matchDate,
    players: last.players.map((p) => ({
      ...p,
      onField: p.role === "STARTER",
      subbedOn: false,
      subbedOff: false,
      onMinute: null,
      onExtra: null,
      offMinute: null,
      offExtra: null,
      sentOff: false,
      suspended: false,
      suspensionEndsActive: null,
      excluded: false,
      entries: 0,
      exits: 0,
      redCards: 0,
      booked: false,
      goals: 0,
    })),
  };
}
