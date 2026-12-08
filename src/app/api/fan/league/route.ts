import { NextResponse } from "next/server";
import { DATA_SOURCE_KIND } from "@/lib/data";
import { deviceToken, setDeviceCookie } from "@/lib/notifications/server";
import { callerKey, publicMessage, serviceClient } from "@/lib/registration/server";
import { isSameOrigin } from "@/lib/same-origin";

/*
 * /api/fan/league — faculty support and poll votes for this browser.
 * POST { action: "support", faculty_id } | { action: "vote", poll_id, option_id }
 * The database enforces the rules (nickname needed to support a faculty,
 * 14-day switch, one vote per poll, rate limits).
 */
export const dynamic = "force-dynamic";

const STATUS: Record<string, number> = { EK401: 401, EK403: 403, EK404: 404, EK409: 409, EK422: 422, EK429: 429 };
const UNAVAILABLE = "This is not available right now.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const db = DATA_SOURCE_KIND === "live" ? serviceClient() : null;
  if (!db) return NextResponse.json({ error: UNAVAILABLE }, { status: 503 });
  let raw: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > 512) return NextResponse.json({ error: "Too long" }, { status: 413 });
    raw = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  let call: { fn: string; args: Record<string, unknown> } | null = null;
  if (raw?.action === "support" && UUID.test(String(raw.faculty_id))) call = { fn: "service_fan_support", args: { p_faculty_id: raw.faculty_id } };
  if (raw?.action === "vote" && UUID.test(String(raw.poll_id)) && /^o\d{1,2}$/.test(String(raw.option_id)))
    call = { fn: "service_fan_poll_vote", args: { p_poll_id: raw.poll_id, p_option_id: raw.option_id } };
  if (!call) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  let token = await deviceToken();
  if (!token) {
    const reg = await db.rpc("service_audience_register", { p_rate_key: await callerKey() });
    if (reg.error) return NextResponse.json({ error: publicMessage(reg.error, UNAVAILABLE) }, { status: reg.error.code === "EK429" ? 429 : 503 });
    token = (reg.data as { token: string }).token;
    await setDeviceCookie(token);
  }
  const { data, error } = await db.rpc(call.fn, { p_token: token, ...call.args });
  if (error) return NextResponse.json({ error: publicMessage(error, UNAVAILABLE) }, { status: STATUS[error.code ?? ""] ?? 503 });
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
