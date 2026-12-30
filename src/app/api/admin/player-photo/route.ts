import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { describeDbError } from "@/lib/admin/errors";
import { assertAdmin } from "@/lib/admin/permissions";
import { sniffType } from "@/lib/registration/rules";
import { serviceClient } from "@/lib/registration/server";
import { isSameOrigin } from "@/lib/same-origin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * /api/admin/player-photo: the private player photo library. ADMIN only.
 * GET ?player=<id>   the saved photo (never cached, never public).
 * POST multipart     player_id, file, consent_by, consent_on, consent_note, credit
 * POST multipart     player_id, remove=1   when permission is withdrawn
 * Photos are turned upright, resized to 800 px and stripped of their hidden
 * details (place, device). Registration photos are never read here.
 */
export const dynamic = "force-dynamic";

const BUCKET = "player-photos";
const MAX_BYTES = 6 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(request: Request) {
  const auth = await assertAdmin();
  if (!auth.ok) return fail(auth.error, 403);
  const player = new URL(request.url).searchParams.get("player") ?? "";
  const store = serviceClient();
  if (!UUID.test(player) || !store) return fail("Not found", 404);
  const db = await createSupabaseServerClient();
  // Read as the signed-in admin: the row, and so the photo, is behind RLS.
  const row = await db.from("player_photos").select("path").eq("player_id", player).maybeSingle();
  if (row.error || !row.data) return fail("Not found", 404);
  const file = await store.storage.from(BUCKET).download(row.data.path as string);
  if (file.error) return fail("Not found", 404);
  return new Response(await file.data.arrayBuffer(), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail("Not allowed", 403);
  const auth = await assertAdmin();
  if (!auth.ok) return fail(auth.error, 403);
  const store = serviceClient();
  if (!store) return fail("Player photos are not available right now.", 503);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES + 64_000) return fail("That photo is larger than 6 MB. Choose a smaller one.", 413);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("The upload could not be read. Try a smaller photo.");
  }
  const player = String(form.get("player_id") ?? "").toLowerCase();
  if (!UUID.test(player)) return fail("Player not found.", 404);
  const db = await createSupabaseServerClient();
  const field = (k: string) => String(form.get(k) ?? "").trim();

  if (field("remove") === "1") {
    const r = await db.rpc("admin_remove_player_photo", { p_player_id: player });
    if (r.error) return fail(describeDbError(r.error));
    const gone = await store.storage.from(BUCKET).remove([r.data as string]);
    if (gone.error) console.error("[player photo] file not deleted");
    revalidatePath("/admin", "layout");
    return NextResponse.json(gone.error ? { ok: false, error: "The photo is no longer used, but its file could not be deleted. Tell the site maintainer." } : { ok: true });
  }

  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return fail("Choose a photo.");
  if (file.size > MAX_BYTES) return fail("That photo is larger than 6 MB. Choose a smaller one.", 413);
  if (field("agreed") !== "on") return fail("Confirm that permission was given.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(field("consent_on"))) return fail("Enter the date permission was given.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffType(bytes.subarray(0, 16));
  if (type !== "image/jpeg" && type !== "image/png" && type !== "image/webp") return fail("Only JPEG, PNG or WebP photos can be used.");
  let jpg: Uint8Array;
  try {
    const sharp = (await import("sharp")).default;
    jpg = await sharp(bytes, { limitInputPixels: 40_000_000 }).rotate().resize(800, 800, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 86 }).toBuffer();
  } catch {
    return fail("That photo could not be read. Try another file.");
  }
  const path = `${player}/${randomBytes(12).toString("base64url")}.jpg`;
  const up = await store.storage.from(BUCKET).upload(path, jpg, { contentType: "image/jpeg", upsert: false });
  if (up.error) return fail("The photo could not be stored. If this keeps happening, the database update may not have been run.", 502);
  const r = await db.rpc("admin_save_player_photo", {
    p_player_id: player, p_path: path, p_consent_by: field("consent_by"), p_consent_on: field("consent_on"), p_consent_note: field("consent_note"), p_credit: field("credit"),
  });
  if (r.error) {
    await store.storage.from(BUCKET).remove([path]);
    return fail(describeDbError(r.error));
  }
  if (r.data) await store.storage.from(BUCKET).remove([r.data as string]).catch(() => null);
  revalidatePath("/admin", "layout");
  return NextResponse.json({ ok: true });
}
