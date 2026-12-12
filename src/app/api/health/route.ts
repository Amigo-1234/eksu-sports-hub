export const dynamic = "force-dynamic";

/**
 * GET /api/health — a cheap liveness check (no database, no page render).
 * Point the hosting health check here instead of "/" so it does not render
 * the full homepage every few seconds.
 */
export function GET() {
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
