import { NextResponse } from "next/server";
import { getAlerts } from "@/lib/admin/data/alerts";
import { assertAdmin } from "@/lib/admin/permissions";

export const dynamic = "force-dynamic";

/** GET /admin/api/alerts : the toolbar bell. ADMIN only, never cached. */
export async function GET() {
  const headers = { "cache-control": "private, no-store" };
  const auth = await assertAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: 403, headers });
  return NextResponse.json({ alerts: await getAlerts() }, { headers });
}
