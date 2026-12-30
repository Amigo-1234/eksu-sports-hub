import type { Metadata } from "next";
import Link from "next/link";
import { FilterForm } from "@/components/admin/FilterForm";
import { ActiveFilters, FilterSearch, FilterSelect, Pager, withQuery } from "@/components/admin/ListTools";
import { PLAYER_TABS } from "@/components/admin/nav";
import { NavIcon } from "@/components/admin/NavIcon";
import { Tabs } from "@/components/admin/Tabs";
import { Badge, btn, Card, Empty, inputCls, PageTitle, TableWrap, td, th } from "@/components/admin/ui";
import { pagePlayers, type PlayerState } from "@/lib/admin/data/players";
import { listFaculties } from "@/lib/admin/data/reference";
import { listTeamRefs } from "@/lib/admin/data/teams";

export const metadata: Metadata = { title: "Players" };

const PATH = "/admin/players";
const SIZE = 50;
const UUID = /^[0-9a-f-]{36}$/i;
const STATES: Record<PlayerState, string> = { squad: "In a squad", none: "Not in a squad", provisional: "Provisional names" };

/** The player register. A registered player still needs a squad place, then selection in a match line-up. */
export default async function PlayersPage({ searchParams }: PageProps<"/admin/players">) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim().slice(0, 60) : "") || undefined;
  const uuid = (k: string) => (UUID.test(str(k) ?? "") ? str(k) : undefined);
  const state = Object.hasOwn(STATES, str("state") ?? "") ? (str("state") as PlayerState) : undefined;
  const page = Math.max(1, Math.floor(Number(str("page"))) || 1);
  const now = { name: str("name"), team: uuid("team"), faculty: uuid("faculty"), state, student: str("student"), season: uuid("season"), sort: str("sort") === "newest" ? "newest" : undefined };
  const [{ rows, total }, teams, faculties] = await Promise.all([pagePlayers({ ...now, newest: now.sort === "newest" }, page, SIZE), listTeamRefs(), listFaculties()]);
  const chips = [
    now.name && { label: `“${now.name}”`, key: "name" },
    now.team && { label: teams.find((t) => t.id === now.team)?.short_name ?? "Team", key: "team" },
    now.faculty && { label: faculties.find((x) => x.id === now.faculty)?.name ?? "Faculty", key: "faculty" },
    state && { label: STATES[state], key: "state" },
    now.student && { label: "Student number", key: "student" },
    now.season && { label: "One season", key: "season" },
  ].filter((c): c is { label: string; key: string } => !!c);
  const add = `/admin/players/new${now.team ? `?team=${now.team}` : ""}`;

  return (
    <>
      <PageTitle
        title="Players"
        actions={
          <>
            <Link href={now.team ? `/admin/squads?team=${now.team}` : "/admin/squads"} className={btn.secondary}>
              Paste a squad list
            </Link>
            <Link href={add} className={btn.primary}>
              <NavIcon name="plus" size={16} /> Add player
            </Link>
          </>
        }
      />
      <Tabs label="Player pages" current={PATH} items={PLAYER_TABS} />
      <Card>
        <FilterForm action={PATH} label="Filter players" values={{ name: now.name, team: now.team, faculty: now.faculty, state, student: now.student }} keep={{ season: now.season, sort: now.sort }}>
          <FilterSearch name="name" value={now.name} placeholder="Player name" />
          <FilterSelect name="team" value={now.team} all="All teams" options={teams.map((t) => ({ value: t.id, label: t.name }))} className="w-[calc(50%-0.25rem)] sm:w-52" />
          <FilterSelect name="state" value={state} all="Any squad status" options={Object.entries(STATES).map(([value, label]) => ({ value, label }))} />
          <FilterSelect name="faculty" value={now.faculty} all="All faculties" options={faculties.map((x) => ({ value: x.id, label: x.name }))} />
          <input name="student" defaultValue={now.student} placeholder="Student number" aria-label="Student number (private)" autoComplete="off" maxLength={40} className={`${inputCls} w-[calc(50%-0.25rem)] sm:w-40`} />
        </FilterForm>
        <ActiveFilters chips={chips.map((c) => ({ label: c.label, href: withQuery(PATH, now, { [c.key]: undefined }) }))} clear={withQuery(PATH, {}, { sort: now.sort })} />
        <div className="mt-3">
          {rows.length === 0 ? (
            <Empty title={chips.length ? "No players match these filters" : "No players registered yet"} action={<Link href={add} className={btn.secondary}>Add player</Link>} />
          ) : (
            <>
              <TableWrap label="Players">
                <table className="w-full min-w-[40rem]">
                  <thead>
                    <tr className="border-b border-line">
                      <th className={th} aria-sort={now.sort ? undefined : "ascending"}>
                        <Link href={withQuery(PATH, now, { sort: now.sort ? undefined : "newest" })} className="hover:text-ink" title={now.sort ? "Sort by name" : "Show newest first"}>
                          Player {now.sort ? "(newest first)" : <span aria-hidden="true">↑</span>}
                        </Link>
                      </th>
                      <th className={th}>Squad</th>
                      <th className={th}>Shirt</th>
                      <th className={th}>Position</th>
                      <th className={th}>Faculty and department</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((p) => (
                      <tr key={p.id} className="hover:bg-subtle">
                        <td className={`${td} max-w-72`}>
                          <Link href={`/admin/players/${p.id}`} className="font-semibold break-words text-brand-fg hover:underline">
                            {p.name ?? "Unnamed player"}
                          </Link>
                          {p.provisional && (
                            <span className="ml-2">
                              <Badge tone="warn">Provisional</Badge>
                            </span>
                          )}
                        </td>
                        <td className={td}>
                          {p.squads.length === 0 ? (
                            <span className="text-ink-muted">Not in a squad</span>
                          ) : (
                            p.squads.map((s, i) => (
                              <span key={i} className="block">
                                {s.team} <span className="text-xs text-ink-muted">{s.season}</span>
                              </span>
                            ))
                          )}
                        </td>
                        <td className={`${td} tabular-nums`}>{p.squads.map((s) => s.shirt_number).join(", ")}</td>
                        <td className={td}>{[...new Set(p.squads.map((s) => s.position).filter(Boolean))].join(", ")}</td>
                        <td className={`${td} max-w-72 text-[13px] text-ink-muted`}>{[p.faculty, p.department].filter(Boolean).join(", ")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
              <Pager page={page} size={SIZE} total={total} noun={total === 1 ? "player" : "players"} href={(n) => withQuery(PATH, now, { page: n > 1 ? String(n) : undefined })} />
            </>
          )}
        </div>
      </Card>
    </>
  );
}
