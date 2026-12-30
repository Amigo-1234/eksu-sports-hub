import type { Metadata } from "next";
import Link from "next/link";
import { PhotoRequest } from "@/components/admin/PhotoRequest";
import { Badge, btn, Card, Empty, PageTitle } from "@/components/admin/ui";
import { listPhotoTeams } from "@/lib/admin/data/photos";
import { photoRequest } from "@/lib/admin/photo-request";
import { formatDateOnly } from "@/lib/admin/time";
import { PLAYER_TABS } from "@/components/admin/nav";
import { Tabs } from "@/components/admin/Tabs";
import { FilterForm } from "@/components/admin/FilterForm";
import { FilterSelect } from "@/components/admin/ListTools";

export const metadata: Metadata = { title: "Player photos" };

/** Who has a photo with permission, and the message to ask the others. */
export default async function PlayerPhotosPage({ searchParams }: PageProps<"/admin/players/photos">) {
  const wanted = (await searchParams).team;
  const { ready, teams } = await listPhotoTeams();
  const team = teams.find((t) => t.id === wanted) ?? teams.find((t) => /galacticos/i.test(t.name)) ?? teams[0];
  const have = (t: (typeof teams)[number]) => t.players.filter((p) => p.photo).length;
  return (
    <>
      <PageTitle title="Player photos" back={{ href: "/admin/players", label: "Players" }} description="Photos for graphics, by team. A photo is saved only with the player's permission, or a parent's or guardian's for anyone under 18." />
      <Tabs label="Player pages" current="/admin/players/photos" items={PLAYER_TABS} />
      {!team ? (
        <Card>
          <Empty title="No squad has named players this season" />
        </Card>
      ) : (
        <div className="space-y-4">
          <Card>
            <FilterForm action="/admin/players/photos" label="Choose a team" values={{ team: team.id }}>
              <FilterSelect name="team" value={team.id} all="Choose a team" options={teams.map((t) => ({ value: t.id, label: `${t.name} (${have(t)} of ${t.players.length})` }))} className="w-full sm:w-96" />
            </FilterForm>
          </Card>
          <Card title="Ask for permission" description="Send this to each player, or to the team group. Keep the replies: they are your proof.">
            <p className="mb-3 rounded-lg border border-line bg-subtle p-3 text-sm whitespace-pre-line">{photoRequest(null, team.name)}</p>
            <PhotoRequest player={null} team={team.name} />
          </Card>
          <Card title={`${team.name} · ${have(team)} of ${team.players.length} photos`}>
            {!ready && <p className="mb-3 text-sm font-semibold text-warn">Saved photos could not be read.</p>}
            <ul className="divide-y divide-line">
              {team.players.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <span className="min-w-0 flex-1 basis-52">
                    <span className="font-bold break-words">
                      {p.shirt} {p.name}
                    </span>
                    <span className="mt-0.5 block text-xs text-ink-muted">{p.photo ? `${p.photo.consent_by === "GUARDIAN" ? "Parent or guardian" : "Player"} agreed on ${formatDateOnly(p.photo.consent_on)}` : "No photo saved"}</span>
                  </span>
                  {p.photo ? <Badge tone="ok">Photo saved</Badge> : <PhotoRequest player={p.name} team={team.name} />}
                  <Link href={`/admin/players/${p.id}#photo`} className={btn.small}>
                    {p.photo ? "Open" : "Add photo"}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </>
  );
}
