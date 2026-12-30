import { NextResponse } from "next/server";
import { searchAdmin } from "@/lib/admin/data/search";
import { assertAdmin } from "@/lib/admin/permissions";

export const dynamic = "force-dynamic";

/** GET /admin/api/search?q= : command palette results. ADMIN only, never cached. */
export async function GET(request: Request) {
  const headers = { "cache-control": "private, no-store" };
  const auth = await assertAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: 403, headers });
  return NextResponse.json({ groups: await searchAdmin(new URL(request.url).searchParams.get("q") ?? "") }, { headers });
}
