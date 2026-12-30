import "server-only";
import { adminDb } from "./db";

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
