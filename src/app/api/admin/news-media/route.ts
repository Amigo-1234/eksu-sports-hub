import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { assertAdmin } from "@/lib/admin/permissions";
import { NEWS_MEDIA_BUCKET, NEWS_MEDIA_MAX_BYTES, newsImageUrl } from "@/lib/news/media";
import { sniffType } from "@/lib/registration/rules";
import { serviceClient } from "@/lib/registration/server";
import { isSameOrigin } from "@/lib/same-origin";

/*
 * POST /api/admin/news-media — one news photo per request (multipart: slug, file).
 * ADMIN only. Checks size and the file's real first bytes (JPEG/PNG/WebP), then
 * stores it in the public news-media bucket with the server-only key under an
 * unguessable name. Nothing is linked to a story until the admin saves it.
 */
export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail("Not allowed", 403);
  const auth = await assertAdmin();
  if (!auth.ok) return fail(auth.error, 403);
  const db = serviceClient();
  if (!db) return fail("Photo uploads are not available right now.", 503);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("The upload could not be read. Try a smaller photo.");
  }
  const file = form.get("file");
  const slug = String(form.get("slug") ?? "draft").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90) || "draft";
  if (!(file instanceof File)) return fail("Choose a photo to upload.");
  if (file.size > NEWS_MEDIA_MAX_BYTES) return fail("That photo is larger than 5 MB. Choose a smaller one.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffType(bytes.subarray(0, 16));
  if (!type || !EXT[type]) return fail("Only JPEG, PNG or WebP photos can be uploaded.");
  const path = `posts/${slug}/${randomBytes(12).toString("base64url")}.${EXT[type]}`;
  const up = await db.storage.from(NEWS_MEDIA_BUCKET).upload(path, bytes, { contentType: type, cacheControl: "31536000", upsert: false });
  if (up.error) return fail("The photo could not be stored. Please try again.", 502);
  return NextResponse.json({ ok: true, path, url: newsImageUrl(path) });
}
