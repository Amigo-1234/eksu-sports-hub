import "server-only";
import { aiMode, GEMINI_MODEL, PER_DAY_SITE, startOfWatDay } from "@/lib/ai/gemini";
import { summariseUsage, type UsageRow } from "@/lib/ai/pricing";
import { adminDb } from "./db";

/** The last 30 days of AI requests with their estimated cost. Never takes the page down. */
export async function aiUsageSummary() {
  const { db } = await adminDb();
  const rows: UsageRow[] = [];
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  for (let from = 0; from < 5000; from += 1000) {
    const { data, error } = await db
      .from("news_ai_usage")
      .select("created_at, action, model, mock, ok, input_tokens, output_tokens")
      .gte("created_at", since)
      .order("id", { ascending: false })
      .range(from, from + 999);
    if (error) console.error("[ai] usage could not be read:", error.message);
    rows.push(...((data ?? []) as UsageRow[]));
    if ((data?.length ?? 0) < 1000) break;
  }
  const day = Date.parse(startOfWatDay());
  return { mode: aiMode(), model: GEMINI_MODEL, paid: process.env.GEMINI_PAID === "1", dailyLimit: PER_DAY_SITE, today: rows.filter((r) => Date.parse(r.created_at) >= day).length, ...summariseUsage(rows) };
}
