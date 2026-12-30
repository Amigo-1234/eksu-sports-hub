import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { ConfirmAction } from "@/components/admin/ConfirmAction";
import { CrestUpload } from "@/components/admin/CrestUpload";
import { crestFor } from "@/lib/crests";
import { newsImageUrl } from "@/lib/news/media";
import { ShareWelcomeLink } from "@/components/admin/ShareWelcomeLink";
import { TeamFields } from "@/components/admin/TeamFields";
import { Badge, btn, Card, Empty, Field, PageTitle, selectCls } from "@/components/admin/ui";
import { createSquad, setTeamActive, updateTeam } from "@/lib/admin/actions/teams";
import { listFaculties, listSeasons, listSports } from "@/lib/admin/data/reference";
import { getTeam, getTeamCrestPath, listSquads } from "@/lib/admin/data/teams";
import { siteOrigin, welcomePath } from "@/lib/site-url";
import { Notice } from "@/components/admin/ListTools";
import { Sections } from "@/components/admin/Sections";
import { MatchTable } from "@/components/admin/MatchTable";
import { pageMatches } from "@/lib/admin/data/matches";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage({ params, searchParams }: PageProps<"/admin/teams/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const created = (await searchParams).created === "1";
  const [team, squads, seasons, faculties, sports, crestPath, matches] = await Promise.all([getTeam(id), listSquads(id), listSeasons(), listFaculties(), listSports(), getTeamCrestPath(id), pageMatches({ team: id }, { page: 1, size: 10, ascending: false })]);
  if (!team) notFound();
  const welcomeUrl = `${await siteOrigin()}${welcomePath(team.id)}`;
  const missing = seasons.filter((s) => !s.archived_at && !squads.some((q) => q.season.id === s.id));
  const crest = (
          <Card title="Crest" description="The team's badge on fixtures, tables, the team page and share cards.">
            <CrestUpload teamId={team.id} teamName={team.name} current={crestPath ? newsImageUrl(crestPath) : null} builtIn={crestFor(team.id) ?? null} />
          </Card>
  );
  const welcome = (
          <Card
            title="Welcome link"
            description={
              team.active
                ? "A shareable congratulations page for the captain. It always shows this team's current name, badge and squad, so you can copy or resend it at any time. It does not mark registration or payment as complete."
                : "This team is inactive. Reactivate it before sharing its welcome link."
            }
          >
            {team.active ? <ShareWelcomeLink url={welcomeUrl} teamName={team.name} /> : null}
          </Card>
  );
  const noSquads = squads.length === 0 && (
            <Card title="Squads">
              <p className="text-sm text-ink-muted">No squads yet. Create one for a season.</p>
            </Card>
          );
  const squadsCard = squads.length > 0 && (
            <Card title="Squads" description="Players are screened first, then added to a season squad.">
              <ul className="divide-y divide-line">
                {squads.map((s) => {
                  const captain = s.players.find((p) => p.is_captain);
                  return (
                    <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <span className="min-w-0">
                        <span className="block font-bold">Squad {s.season.name}</span>
                        <span className="text-xs text-ink-muted">
                          {s.players.length} active player{s.players.length === 1 ? "" : "s"}
                          {captain ? ` · captain No. ${captain.shirt_number}` : ""}
                        </span>
                      </span>
                      <Link href={`/admin/squads?team=${team.id}&season=${s.season.id}`} className={btn.small}>
                        Manage squad
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          );
  const newSquad = missing.length > 0 && (
            <Card title="New squad">
              <ActionForm action={createSquad} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="team_id" value={team.id} />
                <Field label="Season" className="w-56 max-w-full">
                  <select name="season_id" className={selectCls}>
                    {missing.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Submit className={btn.primary}>Create squad</Submit>
              </ActionForm>
            </Card>
          );
  const detailsCard = (
        <Card title="Team details">
          <ActionForm action={updateTeam} guard>
            <TeamFields t={team} faculties={faculties} sports={sports} />
            <Submit className={`${btn.primary} mt-4`}>Save team</Submit>
          </ActionForm>
        </Card>
  );

  return (
    <>
      <PageTitle
        title={team.name}
        back={{ href: "/admin/teams", label: "Teams" }}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {team.active ? <Badge tone="ok">Active</Badge> : <Badge tone="muted">Inactive</Badge>}
            {team.code} · <span className="font-mono">{team.slug}</span>
          </span>
        }
        actions={
          <>
            <Link href={`/admin/players/new?team=${team.id}`} className={btn.secondary}>
              Add player
            </Link>
            <Link href={`/admin/squads?team=${team.id}`} className={btn.primary}>
              Edit squad
            </Link>
          </>
        }
      />
      {created && (
        <Notice action={<Link href={`/admin/squads?team=${team.id}`} className={btn.small}>Create the squad</Link>}>Team created. Next: create its squad, then share the welcome link with the captain.</Notice>
      )}
      <Sections
        label="Team sections"
        initial="overview"
        sections={[
          {
            id: "overview",
            label: "Overview",
            content: (
              <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <Card title="Matches" actions={<Link href={`/admin/matches?team=${team.id}`} className={btn.ghost}>All {matches.total}</Link>}>
                  {matches.rows.length === 0 ? <Empty title="No matches yet" /> : <MatchTable rows={matches.rows} compact />}
                </Card>
                <div className="min-w-0 space-y-4">
                  {noSquads}
                  {squadsCard}
                  {newSquad}
                </div>
              </div>
            ),
          },
          { id: "details-tab", label: "Details", content: <div className="max-w-4xl">{detailsCard}</div> },
          { id: "crest-tab", label: "Crest", note: crestPath || crestFor(team.id) ? undefined : "None", content: <div className="max-w-3xl">{crest}</div> },
          { id: "welcome-tab", label: "Welcome link", content: <div className="max-w-3xl">{welcome}</div> },
          {
            id: "status-tab",
            label: "Status",
            content: (
              <Card title={team.active ? "This team is active" : "This team is inactive"} description="Teams are never deleted, so results stay complete." className="max-w-3xl">
            <ConfirmAction
              action={setTeamActive}
              hidden={{ id: team.id, active: team.active ? "0" : "1" }}
              trigger={team.active ? "Deactivate" : "Reactivate"}
              tone={team.active ? "danger" : "primary"}
              title={team.active ? `Deactivate ${team.name}?` : `Reactivate ${team.name}?`}
              body={team.active ? "Inactive teams cannot be entered into new competitions. Existing fixtures and results are kept." : undefined}
              confirmLabel={team.active ? "Deactivate" : "Reactivate"}
            />
              </Card>
            ),
          },
        ]}
      />
    </>
  );
}
