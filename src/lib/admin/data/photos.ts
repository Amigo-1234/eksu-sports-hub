import "server-only";
import { adminDb, must } from "./db";

/* eslint-disable @typescript-eslint/no-explicit-any -- PostgREST rows are mapped explicitly below. */

export interface PlayerPhotoInfo {
  consent_by: "PLAYER" | "GUARDIAN";
  consent_on: string;
  consent_note: string;
  credit: string;
  created_at: string;
}

/** The saved photo's permission record. `ready` is false until the database update has been run. */
export async function getPlayerPhoto(playerId: string): Promise<{ ready: boolean; photo: PlayerPhotoInfo | null }> {
  const { db } = await adminDb();
  const r = await db.from("player_photos").select("consent_by, consent_on, consent_note, credit, created_at").eq("player_id", playerId).maybeSingle();
  return { ready: !r.error, photo: (r.data as PlayerPhotoInfo | null) ?? null };
}

export interface PhotoTeam {
  id: string;
  name: string;
  players: { id: string; name: string; shirt: number; photo: { consent_by: PlayerPhotoInfo["consent_by"]; consent_on: string } | null }[];
}

/** This season's squads of active teams, and which players have a saved photo with permission. */
export async function listPhotoTeams(): Promise<{ ready: boolean; teams: PhotoTeam[] }> {
  const { db } = await adminDb();
  const [squads, photos] = await Promise.all([
    db.from("squads").select("team:teams!inner(id, name, active), season:seasons!inner(is_current), squad_players(player_id, shirt_number, active, player:players(display_name, is_placeholder))").eq("season.is_current", true).eq("team.active", true).limit(500),
    db.from("player_photos").select("player_id, consent_by, consent_on").limit(1000),
  ]);
  const has = new Map(((photos.data ?? []) as any[]).map((p) => [p.player_id as string, { consent_by: p.consent_by, consent_on: p.consent_on }]));
  const teams = (must(squads, "squads") as any[])
    .map((s): PhotoTeam => ({
      id: s.team.id,
      name: s.team.name,
      players: s.squad_players
        .filter((p: any) => p.active && p.player?.display_name && !p.player.is_placeholder)
        .map((p: any) => ({ id: p.player_id, name: p.player.display_name, shirt: p.shirt_number, photo: has.get(p.player_id) ?? null }))
        .sort((a: any, b: any) => a.shirt - b.shirt),
    }))
    .filter((t) => t.players.length)
    .sort((a, b) => a.name.localeCompare(b.name));
  return { ready: !photos.error, teams };
}
