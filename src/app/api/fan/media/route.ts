import { NextResponse } from "next/server";
import { fanRpc } from "@/lib/fan/server";
import { UUID, type MediaCounts } from "@/lib/fan/types";
import { deviceToken } from "@/lib/notifications/server";

/** GET /api/fan/media?ids=a,b,… → likes, comments and "liked by this browser" for the posts on a feed page. */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ids = [...new Set((new URL(request.url).searchParams.get("ids") ?? "").split(","))].filter((id) => UUID.test(id));
  if (ids.length === 0 || ids.length > 20) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const counts = await fanRpc<Record<string, MediaCounts>>("service_media_counts", { p_ids: ids, p_token: await deviceToken() });
  if (!counts) return NextResponse.json({ error: "Likes are not available right now." }, { status: 503 });
  return NextResponse.json(counts, { headers: { "Cache-Control": "private, no-store" } });
}
