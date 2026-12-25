import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MEDIA_UPLOAD_BUCKET, type MediaKind, type MediaStatus, type PublicPhoto, type UploadedPhoto, type UploadedVideo } from "./core";
import type { Publisher } from "./publisher";

/* Reads for the media desk and the editorial inbox. Every call runs as the
 * signed-in user: the RPCs decide what they may see (own items / admin). */

export interface DeskTeam { id: string; name: string; short_name: string; crest_path: string | null }
export interface DeskMatch { id: string; home_team_id: string; away_team_id: string; label: string; competition: string; competition_id: string; scheduled_at: string; status: string }
export interface DeskPlayer { id: string; name: string; team_id: string; shirt: number | null }
export interface DeskCompetition { id: string; name: string; short_name: string | null }
export interface DeskContext { teams: DeskTeam[]; matches: DeskMatch[]; players: DeskPlayer[]; competitions: DeskCompetition[] }

export interface MyItem {
  id: string; kind: MediaKind; status: MediaStatus; title: string; team_id: string | null; updated_at: string;
  submitted_at: string | null; published_at: string | null; slug: string | null; feedback: string | null;
  photos: number; cover: string | null; video_id: string | null;
}

export interface MediaEvent { action: string; note: string | null; at: string; actor: string | null }

export interface MediaItemFull {
  id: string; kind: MediaKind; status: MediaStatus; category: string; title: string; description: string; body: string;
  team_id: string | null; match_id: string | null; competition_id: string | null; player_ids: string[];
  video_provider: string | null; video_id: string | null; video_channel: string | null; video_channel_url: string | null;
  photos: UploadedPhoto[]; public_photos: PublicPhoto[]; credit: string; rights_confirmed_at: string | null;
  people_consent: string | null; featured: boolean; slug: string | null; feedback: string | null; news_post_id: string | null;
  created_by: string; created_at: string; updated_at: string; submitted_at: string | null; approved_at: string | null; published_at: string | null;
  team_name: string | null; match_label: string | null; competition_name: string | null;
  created_by_name: string | null; approved_by_name: string | null; published_by_name: string | null;
  publisher: Publisher; team_ids: string[]; video_file: UploadedVideo | null; public_video: UploadedVideo | null;
  players: { id: string; name: string }[]; events: MediaEvent[];
}

export async function deskContext(): Promise<DeskContext> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("media_rep_context");
  if (error) throw new Error(error.message);
  return data as DeskContext;
}

export async function myItems(): Promise<MyItem[]> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("media_my_items");
  if (error) throw new Error(error.message);
  return (data ?? []) as MyItem[];
}

export async function getMediaItem(id: string): Promise<MediaItemFull | null> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("media_get", { p_id: id });
  if (error) return null;
  return data as MediaItemFull;
}

/**
 * Short-lived links to private uploads (previews before publishing). Storage
 * checks the caller may read them (uploader or admin).
 */
export async function signedUrls(paths: string[], seconds = 3600, bucket = MEDIA_UPLOAD_BUCKET): Promise<Record<string, string>> {
  const list = [...new Set(paths.filter(Boolean))];
  if (list.length === 0) return {};
  const db = await createSupabaseServerClient();
  const { data } = await db.storage.from(bucket).createSignedUrls(list, seconds);
  const out: Record<string, string> = {};
  for (const r of data ?? []) if (r.path && r.signedUrl) out[r.path] = r.signedUrl;
  return out;
}
