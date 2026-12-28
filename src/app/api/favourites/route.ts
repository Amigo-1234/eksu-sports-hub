import type { NextRequest } from "next/server";
import { getMatches, getPlayerDirectory, getTeams } from "@/lib/data";
import type { FavouriteDetails } from "@/lib/favourites";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX = 40;
const ids = (v: string | null) => [...new Set((v ?? "").split(",").filter((x) => UUID.test(x)))].slice(0, MAX);

/**
 * GET /api/favourites?m=<match ids>&p=<player ids> — public details for the
 * matches and players a visitor starred in their browser. Nothing is stored
 * or logged against them; hidden or removed players are simply left out.
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const m = ids(q.get("m"));
  const p = ids(q.get("p"));
  try {
    const [matches, dir, teams] = await Promise.all([
      m.length ? getMatches({ ids: m }) : [],
      p.length ? getPlayerDirectory() : null,
      p.length ? getTeams() : [],
    ]);
    const teamById = new Map(teams.map((t) => [t.id, t]));
    const players = p.flatMap((id): FavouriteDetails["players"] => {
      const e = dir?.byId.get(id);
      if (!e) return [];
      const t = teamById.get(e.player.teamId);
      return [{ id, name: e.player.name, path: e.path, shirtNumber: e.player.shirtNumber, position: e.player.position, team: t ? { name: t.name, colors: t.colors } : null }];
    });
    const body: FavouriteDetails = { matches, players };
    return Response.json(body, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Could not load favourites" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
