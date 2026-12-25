import { NextResponse } from "next/server";
import { getPastMatch, getMatches } from "@/lib/data";

/*
 * GET /api/last-lineup?team=<id>&before=<matchId> — the team's most recent
 * confirmed (public) starting line-up: formation and each player's shirt,
 * role and pitch position. Public data only; used to suggest a team sheet.
 */
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const team = url.searchParams.get("team") ?? "";
  const before = url.searchParams.get("before") ?? "";
  if (!UUID.test(team)) return NextResponse.json({ error: "Invalid team" }, { status: 400 });
  const recent = (await getMatches({ scope: "results", teamId: team }).catch(() => []))
    .filter((m) => m.status === "FULL_TIME" && m.id !== before)
    .slice(0, 3);
  for (const m of recent) {
    const sheet = (await getPastMatch(m.id).catch(() => null))?.lineups?.find((l) => l.teamId === team && !l.demo);
    if (sheet && sheet.players.some((p) => p.role === "STARTER")) {
      return NextResponse.json({
        from: m.kickoffAt,
        formation: sheet.formation,
        players: sheet.players.map((p) => ({ shirt: p.shirtNumber, role: p.role, x: p.x, y: p.y, captain: p.captain })),
      });
    }
  }
  return NextResponse.json({ from: null, formation: null, players: [] });
}
