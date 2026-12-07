import "server-only";
import { FEATURED_MATCH, parseFeaturedSetting, type FeaturedMatchConfig } from "@/lib/featured-match";
import { adminDb } from "./db";

/** The current homepage countdown; `ready` is false until the site_settings table exists. */
export async function getFeaturedSetting(): Promise<{ ready: boolean; featured: FeaturedMatchConfig | null }> {
  const { db } = await adminDb();
  const res = await db.from("site_settings").select("value").eq("key", "featured_match").maybeSingle();
  if (res.error) return { ready: false, featured: null };
  return { ready: true, featured: res.data ? parseFeaturedSetting((res.data as { value: unknown }).value) : FEATURED_MATCH };
}
