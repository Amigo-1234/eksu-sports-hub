import { NextResponse } from "next/server";
import { DATA_SOURCE_KIND } from "@/lib/data";
import { deviceToken } from "@/lib/notifications/server";
import { callerKey, publicMessage, serviceClient } from "@/lib/registration/server";
import { isSameOrigin } from "@/lib/same-origin";

/*
 * /api/follow — fans follow teams with the light sign-in (a name on this
 * browser's device cookie). Following never turns on push alerts.
 *
 * GET ?team=<id>   → { signed_in, following, count }
 * GET ?list=1      → { teams: [ids] } this device follows
 * POST {team, follow} → new state (needs the light sign-in first)
 */
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const db = DATA_SOURCE_KIND === "live" ? serviceClient() : null;
  const token = await deviceToken();
  if (url.searchParams.get("list")) {
    if (!db || !token) return NextResponse.json({ teams: [] });
    const { data, error } = await db.rpc("service_followed_teams", { p_token: token });
    return NextResponse.json({ teams: error ? [] : (data ?? []) });
  }
  const team = url.searchParams.get("team") ?? "";
  if (!UUID.test(team)) return NextResponse.json({ error: "Invalid team" }, { status: 400 });
  if (!db) return NextResponse.json({ signed_in: false, following: false, count: null });
  const { data, error } = await db.rpc("service_team_follow_state", { p_token: token ?? "", p_team_id: team });
  return error ? NextResponse.json({ signed_in: false, following: false, count: null }) : NextResponse.json(data);
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const db = DATA_SOURCE_KIND === "live" ? serviceClient() : null;
  if (!db) return NextResponse.json({ error: "Following is not available right now." }, { status: 503 });
  let body: { team?: unknown; follow?: unknown };
  try {
    const text = await request.text();
    if (text.length > 512) return NextResponse.json({ error: "Too long" }, { status: 413 });
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const team = typeof body.team === "string" ? body.team : "";
  if (!UUID.test(team) || typeof body.follow !== "boolean") return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const token = await deviceToken();
  if (!token) return NextResponse.json({ error: "Tell us your name first to follow teams", signin: true }, { status: 403 });
  const { data, error } = await db.rpc("service_team_follow", { p_token: token, p_team_id: team, p_follow: body.follow, p_rate_key: await callerKey() });
  if (error) {
    const status = error.code === "EK403" || error.code === "EK401" ? 403 : error.code === "EK404" ? 404 : error.code === "EK429" ? 429 : 503;
    return NextResponse.json({ error: publicMessage(error, "Following is not available right now."), signin: status === 403 }, { status });
  }
  return NextResponse.json(data);
}
