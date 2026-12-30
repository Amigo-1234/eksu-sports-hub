import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Every registered player's name, public or not, so it can be hidden in free
 * text. Throws when the list cannot be read: then nothing is sent to Gemini.
 */
export async function registeredNames(db: SupabaseClient): Promise<string[]> {
  const out: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("players").select("display_name").order("id").range(from, from + 999);
    if (error) throw new Error(`player names: ${error.message}`);
    for (const r of data as { display_name: string | null }[]) if (r.display_name) out.push(r.display_name);
    if (data.length < 1000) return out;
  }
}
