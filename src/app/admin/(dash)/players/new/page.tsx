import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { NameCheck } from "@/components/admin/NameCheck";
import { SearchSelect } from "@/components/admin/SearchSelect";
import { btn, Card, Field, inputCls, PageTitle, selectCls } from "@/components/admin/ui";
import { registerPlayer } from "@/lib/admin/actions/players";
import { listCompetitionOptions } from "@/lib/admin/data/competitions";
import { listFaculties, listSeasons } from "@/lib/admin/data/reference";
import { listTeamRefs } from "@/lib/admin/data/teams";

export const metadata: Metadata = { title: "Add player" };

/** One player. The team and season are filled in when you come from a team or squad. */
export default async function NewPlayerPage({ searchParams }: PageProps<"/admin/players/new">) {
  const sp = await searchParams;
  const [teams, seasons, faculties, competitions] = await Promise.all([listTeamRefs(), listSeasons(), listFaculties(), listCompetitionOptions()]);
  const team = teams.find((t) => t.id === sp.team && t.active)?.id ?? "";
  const season = seasons.find((s) => s.id === sp.season && !s.archived_at)?.id ?? seasons.find((s) => s.is_current)?.id ?? "";
  return (
    <>
      <PageTitle title="Add player" back={{ href: "/admin/players", label: "Players" }} description="Save the player, then give them a shirt number in the squad." />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,48rem)_18rem]">
        <Card id="register" title="Player details">
          <ActionForm action={registerPlayer} resetOnSuccess guard>
            <div className="grid gap-3 sm:grid-cols-2">
              <NameCheck />
              <Field label="Student / matric number" hint="Private. Used to prevent duplicate registrations.">
                <input name="student_id" required maxLength={40} className={inputCls} autoComplete="off" />
              </Field>
              <Field label="Department (optional)">
                <select name="department_id" defaultValue="" className={selectCls}>
                  <option value="">Not recorded</option>
                  {faculties.map((f) => (
                    <optgroup key={f.id} label={f.name}>
                      {f.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </Field>
              <Field label="Faculty (optional)" hint="Filled from the department when left blank.">
                <select name="faculty_id" defaultValue="" className={selectCls}>
                  <option value="">From department / not recorded</option>
                  {faculties.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Team">
                <SearchSelect name="team_id" required defaultValue={team} placeholder="Type a team name" options={teams.filter((t) => t.active).map((t) => ({ value: t.id, label: t.name, hint: t.code }))} />
              </Field>
              <Field label="Season">
                <select name="season_id" required defaultValue={season} className={selectCls}>
                  {seasons
                    .filter((s) => !s.archived_at)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {s.is_current ? " (current)" : ""}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="Competition (optional)" hint="Leave blank: the screening covers the whole season.">
                <select name="competition_id" defaultValue="" className={selectCls}>
                  <option value="">Whole season</option>
                  {competitions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.season}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Notes (optional, private)" className="sm:col-span-2">
                <input name="notes" maxLength={500} className={inputCls} />
              </Field>
            </div>
            <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
              <Submit className={btn.primary}>Save player</Submit>
              <button name="another" value="1" className={btn.secondary}>
                Save and add another
              </button>
            </div>
          </ActionForm>
        </Card>
        <Card title="Adding a whole team?">
          <p className="text-[13px] text-ink-muted">Paste a list of names and shirt numbers on the squad page. You check every row before anything is saved.</p>
          <Link href={team ? `/admin/squads?team=${team}&season=${season}` : "/admin/squads"} className={`${btn.small} mt-3`}>
            Open squads
          </Link>
        </Card>
      </div>
    </>
  );
}
