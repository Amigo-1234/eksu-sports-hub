import { randomBytes } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { assertAdmin } from "@/lib/admin/permissions";
import { PUBLIC_DATA_TAG } from "@/lib/data/cacheTags";
import { NEWS_MEDIA_BUCKET, NEWS_MEDIA_MAX_BYTES, newsImageUrl } from "@/lib/news/media";
import { sniffType } from "@/lib/registration/rules";
import { serviceClient } from "@/lib/registration/server";
import { isSameOrigin } from "@/lib/same-origin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * POST /api/admin/team-crest — upload (multipart: team_id, file) or remove
 * (team_id, remove=1) a team's crest. ADMIN only, same-origin. The image is
 * checked by its real first bytes, squared onto a transparent 512 px PNG and
 * stored in the public news-media bucket; teams.crest_path is saved as the
 * signed-in admin (RLS + audit), then public pages are refreshed.
 */
export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIZE = 512;

async function toSquarePng(bytes: Uint8Array): Promise<Uint8Array> {
  const sharp = (await import("sharp")).default;
  return sharp(bytes, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize(SIZE, SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail("Not allowed", 403);
  const auth = await assertAdmin();
  if (!auth.ok) return fail(auth.error, 403);
  const storage = serviceClient();
  if (!storage) return fail("Crest uploads are not available right now.", 503);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("The upload could not be read. Try a smaller image.");
  }
  const teamId = String(form.get("team_id") ?? "");
  if (!UUID.test(teamId)) return fail("Team not found.", 404);
  const db = await createSupabaseServerClient();
  const team = await db.from("teams").select("id, crest_path").eq("id", teamId).maybeSingle();
  if (team.error?.code === "42703") return fail("Crest uploads need a database update first. Ask the site maintainer to apply it.", 503);
  if (team.error || !team.data) return fail("Team not found.", 404);
  const previous = (team.data as { crest_path: string | null }).crest_path;

  let path: string | null = null;
  if (form.get("remove") !== "1") {
    const file = form.get("file");
    if (!(file instanceof File)) return fail("Choose an image to upload.");
    if (file.size > NEWS_MEDIA_MAX_BYTES) return fail("That image is larger than 5 MB. Choose a smaller one.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniffType(bytes.subarray(0, 16));
    if (type !== "image/png" && type !== "image/jpeg" && type !== "image/webp") return fail("Only PNG, JPEG or WebP images can be uploaded.");
    let png: Uint8Array;
    try {
      png = await toSquarePng(bytes);
    } catch {
      return fail("That image could not be read. Try another file (PNG works best).");
    }
    path = `crests/${teamId.toLowerCase()}/${randomBytes(12).toString("base64url")}.png`;
    const up = await storage.storage.from(NEWS_MEDIA_BUCKET).upload(path, png, { contentType: "image/png", cacheControl: "31536000", upsert: false });
    if (up.error) return fail("The crest could not be stored. Please try again.", 502);
  }

  const saved = await db.from("teams").update({ crest_path: path }).eq("id", teamId).select("id").maybeSingle();
  if (saved.error || !saved.data) {
    if (path) await storage.storage.from(NEWS_MEDIA_BUCKET).remove([path]);
    return fail("The crest could not be saved. Please try again.", 502);
  }
  if (previous && previous !== path) await storage.storage.from(NEWS_MEDIA_BUCKET).remove([previous]).catch(() => null);

  revalidateTag(PUBLIC_DATA_TAG, { expire: 0 });
  revalidatePath("/admin", "layout");
  return NextResponse.json({ ok: true, url: path ? newsImageUrl(path) : null });
}
