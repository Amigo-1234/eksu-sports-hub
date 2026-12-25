import { getMatches } from "@/lib/data";
import { getNews } from "@/lib/news/source";

export const dynamic = "force-dynamic";

/** One database read per 15 seconds at most, however many visitors ask. */
const TTL_MS = 15_000;
let memo: { at: number; body: Promise<{ live: number; news: number | null }> } | null = null;

async function load() {
  const [live, news] = await Promise.all([
    getMatches({ scope: "live" }).then((l) => l.length, () => 0),
    getNews({ page: 1, limit: 1 }).then((n) => Date.parse(n.items[0]?.publishedAt ?? ""), () => NaN),
  ]);
  return { live, news: Number.isNaN(news) ? null : news };
}

/** GET /api/shell — live-match count and newest-article time for the header (public, tiny, no personal data). */
export async function GET() {
  if (!memo || Date.now() - memo.at > TTL_MS) memo = { at: Date.now(), body: load() };
  return Response.json(await memo.body, { headers: { "Cache-Control": "public, max-age=15" } });
}
