"use client";

import { useAlerts } from "@/components/notifications/AlertsProvider";
import { createIdStore } from "@/components/favourites/store";

/*
 * My Teams: the clubs a fan follows on this browser (no account). Stored in
 * localStorage; teams followed for alerts count too, so existing followers
 * see their teams straight away.
 */

const store = createIdStore("eksu-my-teams-v1", 12, "first");

export const toggleMyTeam = store.toggle;
export const useIsStarred = store.useHas;

/** Starred teams plus teams with alerts on, starred first. */
export function useMyTeams(): string[] {
  const starred = store.useIds();
  const alerts = useAlerts();
  const followed = alerts.state.teams.filter((t) => t.enabled).map((t) => t.team_id);
  const extra = followed.filter((id) => !starred.includes(id));
  return extra.length ? [...starred, ...extra] : starred;
}
