import type { Metadata } from "next";
import { AssignTeamForm, InviteRepForm, RepActiveButton, RevokeRepButton, UnassignTeamButton } from "@/components/admin/MediaForms";
import { Badge, Card, Empty, PageTitle } from "@/components/admin/ui";
import { staffAccountsConfigured } from "@/lib/admin/authAdmin";
import { mediaReps } from "@/lib/admin/data/media";
import { listTeamRefs } from "@/lib/admin/data/teams";
import { formatWatDateTime } from "@/lib/admin/time";
import { MEDIA_STATUS_LABEL, type MediaStatus } from "@/lib/media/core";
import { MEDIA_TABS } from "@/components/admin/nav";
import { Tabs } from "@/components/admin/Tabs";

export const metadata: Metadata = { title: "Media representatives" };

export default async function MediaRepsPage() {
  const [reps, teams] = await Promise.all([mediaReps(), listTeamRefs()]);
  const teamOpts = teams.filter((t) => t.active).map((t) => ({ id: t.id, name: t.name })).sort((a, b) => a.name.localeCompare(b.name));
  const canInvite = staffAccountsConfigured();
  return (
    <>
      <PageTitle
        back={{ href: "/admin/media", label: "Media Centre" }}
        title="Media representatives"
        description="Team media accounts can submit photos, videos and story proposals for their assigned teams only. They cannot publish, see other teams' submissions or use the admin dashboard."
      />
      <Tabs label="Pages" current="/admin/media/reps" items={MEDIA_TABS} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card title={`${reps.length} representative${reps.length === 1 ? "" : "s"}`}>
          {reps.length === 0 ? (
            <Empty title="No media representatives yet">Invite one with the form.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {reps.map((r) => {
                const assigned = new Set(r.teams.map((t) => t.team_id));
                return (
                  <li key={r.user_id} className="space-y-2 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold">{r.name}</p>
                        <p className="text-xs break-all text-ink-muted">{r.email}</p>
                        <p className="text-xs text-ink-faint">Last sign-in: {r.last_sign_in_at ? formatWatDateTime(r.last_sign_in_at) : "Never"}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {r.deactivated_at ? <Badge tone="bad">Suspended</Badge> : !r.has_role ? <Badge tone="muted">Access revoked</Badge> : <Badge tone="ok">Active</Badge>}
                        {r.has_role && <RepActiveButton userId={r.user_id} active={!r.deactivated_at} />}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {r.teams.length === 0 && <span className="text-xs text-ink-faint">No team assigned</span>}
                      {r.teams.map((t) => (
                        <span key={t.team_id} className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs">
                          <strong>{t.name}</strong>
                          <UnassignTeamButton userId={r.user_id} teamId={t.team_id} name={t.name} />
                        </span>
                      ))}
                    </div>
                    {!r.deactivated_at && <AssignTeamForm userId={r.user_id} teams={teamOpts.filter((t) => !assigned.has(t.id))} />}
                    <p className="text-xs text-ink-muted">
                      {Object.entries(r.counts).length === 0
                        ? "No submissions yet."
                        : Object.entries(r.counts)
                            .map(([s, n]) => `${MEDIA_STATUS_LABEL[s as MediaStatus]}: ${n}`)
                            .join(" · ")}
                    </p>
                    {r.has_role && <RevokeRepButton userId={r.user_id} teamIds={r.teams.map((t) => t.team_id)} />}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card title="Invite a representative" description="Creates an account without a password and shows a one-time link to send privately. They choose a password, then sign in at /media-desk.">
          {canInvite ? <InviteRepForm teams={teamOpts} /> : <p className="text-sm text-ink-muted">Account creation is not configured on this deployment.</p>}
        </Card>
      </div>
    </>
  );
}
