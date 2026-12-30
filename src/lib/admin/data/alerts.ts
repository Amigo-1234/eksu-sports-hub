import "server-only";
import { adminDb } from "./db";
import { mediaAwaitingReview } from "./media";

export interface Alert {
  key: string;
  count: number;
  label: string;
  href: string;
  urgent: boolean;
}

/** Only what cannot wait: small counts, read when the toolbar asks. */
export async function getAlerts(): Promise<Alert[]> {
  const { db } = await adminDb();
  const now = Date.now();
  const iso = (h: number) => new Date(now + h * 3600_000).toISOString();
  const head = { count: "exact" as const, head: true };
  const n = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
    const r = await q;
    return r.error ? 0 : (r.count ?? 0);
  };
  const [live, soon, overdue, media] = await Promise.all([
    n(db.from("matches").select("id", head).in("status", ["1H", "HT", "2H"])),
    db.from("matches").select("id, operator_assignments(role, active)").eq("status", "SCHEDULED").gte("scheduled_at", iso(-1)).lte("scheduled_at", iso(3)).limit(50),
    n(db.from("matches").select("id", head).eq("status", "SCHEDULED").lt("scheduled_at", iso(-3))),
    mediaAwaitingReview(),
  ]);
  const bare = ((soon.data ?? []) as { operator_assignments: { role: string; active: boolean }[] | null }[]).filter((m) => !(m.operator_assignments ?? []).some((a) => a.active && a.role === "PRIMARY")).length;
  const s = (c: number) => (c === 1 ? "" : "es");
  return [
    { key: "soon", count: bare, label: `match${s(bare)} within 3 hours with no operator`, href: "/admin/assignments", urgent: true },
    { key: "live", count: live, label: `match${s(live)} live now`, href: "/admin/live", urgent: true },
    { key: "overdue", count: overdue, label: `past match${s(overdue)} without a result`, href: "/admin/matches/results", urgent: false },
    { key: "media", count: media, label: `media post${media === 1 ? "" : "s"} to review`, href: "/admin/media", urgent: false },
  ].filter((a) => a.count > 0);
}
