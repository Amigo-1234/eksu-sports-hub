import { assertAdmin } from "@/lib/admin/permissions";
import { listApprovedApplications } from "@/lib/admin/data/registrations";

/** CSV of approved teams (admin only; no matriculation numbers). */
export async function GET(_: Request, ctx: RouteContext<"/admin/registrations/windows/[id]/export">) {
  const auth = await assertAdmin();
  if (!auth.ok) return new Response("Forbidden", { status: 403 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const rows = await listApprovedApplications(id);
  // Quote every cell; neutralise spreadsheet formulas (=, +, -, @).
  const cell = (v: unknown) => `"${String(v ?? "").replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const lines = [
    ["Reference", "Team", "Kind", "Representative", "Phone", "Email", "Players", "Captain", "Approved (UTC)"],
    ...rows.map((r) => [r.reference, r.team, r.kind, r.representative, r.phone, r.email, r.players, r.captain, r.approved_at]),
  ].map((l) => l.map(cell).join(","));
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="approved-teams.csv"`,
      "cache-control": "no-store",
    },
  });
}
