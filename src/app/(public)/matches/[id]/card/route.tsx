import { ImageResponse } from "next/og";
import { getMatch } from "@/lib/data";
import { cardKey, readCard, writeCard } from "@/lib/card-cache";
import { CARD_DESIGN_VERSION, CARD_SIZE, MatchCard, cardFonts, type CardFormat } from "@/lib/match-card";
import { isLive } from "@/lib/status";

/** GET /matches/:id/card?format=status|wide → PNG share card for the match. */
export async function GET(request: Request, { params }: RouteContext<"/matches/[id]/card">) {
  const { id } = await params;
  const match = await getMatch(id);
  if (!match) return new Response("Not found", { status: 404 });
  const format: CardFormat = new URL(request.url).searchParams.get("format") === "wide" ? "wide" : "status";
  const live = isLive(match.status);
  // Live scores change: short cache while in play, longer otherwise.
  const cacheControl = live ? "public, max-age=30, s-maxage=30" : "public, max-age=300, s-maxage=300, stale-while-revalidate=600";

  // Not live: reuse the card drawn for exactly this match state, if any.
  const key = live ? null : cardKey(match.id, format, { v: CARD_DESIGN_VERSION, match });
  if (key) {
    const saved = await readCard(key);
    if (saved) return new Response(new Uint8Array(saved), { headers: { "Content-Type": "image/png", "Cache-Control": cacheControl } });
  }
  try {
    const image = new ImageResponse(await MatchCard({ match, format }), {
      ...CARD_SIZE[format],
      fonts: await cardFonts(),
      headers: { "Cache-Control": cacheControl },
    });
    if (!key) return image;
    const png = await image.arrayBuffer();
    void writeCard(key, png);
    return new Response(png, { headers: { "Content-Type": "image/png", "Cache-Control": cacheControl } });
  } catch (e) {
    console.error("[match-card]", e instanceof Error ? e.message : e);
    return new Response("Could not draw the card", { status: 500 });
  }
}
