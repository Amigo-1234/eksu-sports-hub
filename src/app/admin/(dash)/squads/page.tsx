import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { SquadPaste } from "@/components/admin/SquadPaste";
import { SquadEditor } from "@/components/admin/SquadEditor";
import { btn, Card, Empty, PageTitle } from "@/components/admin/ui";
import { createSquad } from "@/lib/admin/actions/teams";
import { getSquad } from "@/lib/admin/data/players";
import { listSeasons } from "@/lib/admin/data/reference";
import { personalDataAllowed } from "@/lib/ai/gemini";
import { listTeamRefs } from "@/lib/admin/data/teams";
import { FilterForm } from "@/components/admin/FilterForm";
import { FilterSelect } from "@/components/admin/ListTools";

export const metadata: Metadata = { title: "Squads" };

/** Team → Season → Squad. Only screened, CLEARED players can be added. */
export default async function SquadsPage({ searchParams }: PageProps<"/admin/squads">) {
  const sp = await searchParams;
  const [teams, seasons] = await Promise.all([listTeamRefs(), listSeasons()]);
  const teamId = typeof sp.team === "string" && teams.some((t) => t.id === sp.team) ? sp.team : "";
  const seasonId =
    typeof sp.season === "string" && seasons.some((s) => s.id === sp.season) ? sp.season : (seasons.find((s) => s.is_current)?.id ?? seasons[0]?.id ?? "");
  const team = teams.find((t) => t.id === teamId);
  const season = seasons.find((s) => s.id === seasonId);
  const data = team && season ? await getSquad(team.id, season.id) : null;
  const scope = team && season ? `${team.short_name} ${season.name}` : "";

  return (
    <>
      <PageTitle title="Squads" description="Choose a team and season. Shirt numbers are unique within a squad; one captain per squad." />
      <Card className="mb-4">
        <FilterForm action="/admin/squads" label="Choose a squad" values={{ team: teamId, season: seasonId }}>
          <FilterSelect name="team" value={teamId} all="Choose a team" options={teams.map((t) => ({ value: t.id, label: `${t.name}${t.active ? "" : " (inactive)"}` }))} className="w-full sm:w-80" />
          <FilterSelect name="season" value={seasonId} all="Season" options={seasons.map((x) => ({ value: x.id, label: `${x.name}${x.is_current ? " (current)" : ""}` }))} className="w-full sm:w-56" />
        </FilterForm>
      </Card>
      {!team || !season ? (
        <Card>
          <Empty title="Choose a team to see its squad" />
        </Card>
      ) : data?.squad ? (
        <Card
          title={`${team.name} — ${season.name}`}
          description={`${data.members.filter((m) => m.active).length} active players`}
          actions={
            <>
              <Link href={`/admin/players/new?team=${team.id}&season=${season.id}`} className={btn.small}>
                Register a new player
              </Link>
              <Link href={`/admin/teams/${team.id}`} className={btn.ghost}>
                Team page
              </Link>
            </>
          }
        >
          <div className="mb-4">
            <SquadPaste photos={personalDataAllowed()} squadId={data.squad.id} teamId={team.id} seasonId={season.id} takenShirts={data.members.filter((m) => m.active).map((m) => m.shirt_number)} />
          </div>
          <SquadEditor squadId={data.squad.id} members={data.members} candidates={data.candidates} scopeLabel={scope} />
        </Card>
      ) : (
        <Card title={`${team.name} — ${season.name}`}>
          <Empty title="No squad for this season">
            <ActionForm action={createSquad}>
              <input type="hidden" name="team_id" value={team.id} />
              <input type="hidden" name="season_id" value={seasonId} />
              <Submit className={`${btn.primary} mt-2`}>Create squad</Submit>
            </ActionForm>
          </Empty>
        </Card>
      )}
    </>
  );
}
