import type { Metadata } from "next";
import Link from "next/link";
import { FilterForm } from "@/components/admin/FilterForm";
import { ActiveFilters, FilterSearch, FilterSelect, Pager, withQuery } from "@/components/admin/ListTools";
import { NavIcon } from "@/components/admin/NavIcon";
import { Badge, btn, Card, Empty, PageTitle, Swatch, TableWrap, td, th } from "@/components/admin/ui";
import { listFaculties } from "@/lib/admin/data/reference";
import { pageTeams } from "@/lib/admin/data/teams";

export const metadata: Metadata = { title: "Teams" };

const PATH = "/admin/teams";
const SIZE = 50;
const KIND = { FACULTY: "Faculty", DEPARTMENT: "Department", OTHER: "Other" } as const;

export default async function TeamsPage({ searchParams }: PageProps<"/admin/teams">) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim().slice(0, 60) : "") || undefined;
  const faculty = /^[0-9a-f-]{36}$/i.test(str("faculty") ?? "") ? str("faculty") : undefined;
  const state = str("state") === "active" || str("state") === "inactive" ? (str("state") as "active" | "inactive") : undefined;
  const page = Math.max(1, Math.floor(Number(str("page"))) || 1);
  const now = { q: str("q"), faculty, state };
  const [{ rows, total }, faculties] = await Promise.all([pageTeams(now, page, SIZE), listFaculties()]);
  const chips = [
    now.q && { label: `“${now.q}”`, key: "q" },
    faculty && { label: faculties.find((f) => f.id === faculty)?.name ?? "Faculty", key: "faculty" },
    state && { label: state === "active" ? "Active" : "Inactive", key: "state" },
  ].filter((c): c is { label: string; key: string } => !!c);
  return (
    <>
      <PageTitle
        title="Teams"
        actions={
          <Link href="/admin/teams/new" className={btn.primary}>
            <NavIcon name="plus" size={16} /> Add team
          </Link>
        }
      />
      <Card>
        <FilterForm action={PATH} label="Filter teams" values={now}>
          <FilterSearch value={now.q} placeholder="Name, code or web address" />
          <FilterSelect name="faculty" value={faculty} all="All faculties" options={faculties.map((f) => ({ value: f.id, label: f.name }))} className="w-[calc(50%-0.25rem)] sm:w-52" />
          <FilterSelect name="state" value={state} all="Active and inactive" options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} className="w-[calc(50%-0.25rem)] sm:w-48" />
        </FilterForm>
        <ActiveFilters chips={chips.map((c) => ({ label: c.label, href: withQuery(PATH, now, { [c.key]: undefined }) }))} clear={PATH} />
        <div className="mt-3">
          {rows.length === 0 ? (
            <Empty title={chips.length ? "No teams match these filters" : "No teams yet"} />
          ) : (
            <>
              <TableWrap label="Teams">
                <table className="w-full min-w-[42rem]">
                  <thead>
                    <tr className="border-b border-line">
                      <th className={th}>Team</th>
                      <th className={th}>Code</th>
                      <th className={th}>Type</th>
                      <th className={th}>Faculty and department</th>
                      <th className={th}>Status</th>
                      <th className={th}>
                        <span className="sr-only">Shortcuts</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((t) => (
                      <tr key={t.id} className="hover:bg-subtle">
                        <td className={`${td} max-w-80`}>
                          <span className="flex items-center gap-2">
                            <Swatch color={t.color_primary} />
                            <Link href={`/admin/teams/${t.id}`} className="font-semibold break-words text-brand-fg hover:underline">
                              {t.name}
                            </Link>
                          </span>
                        </td>
                        <td className={td}>{t.code}</td>
                        <td className={td}>{KIND[t.kind]}</td>
                        <td className={`${td} max-w-72 text-[13px] text-ink-muted`}>{[t.faculty?.name, t.department?.name].filter(Boolean).join(", ")}</td>
                        <td className={td}>{t.active ? "Active" : <Badge tone="muted">Inactive</Badge>}</td>
                        <td className={`${td} text-right whitespace-nowrap`}>
                          <Link href={`/admin/squads?team=${t.id}`} className={btn.ghost}>
                            Squad<span className="sr-only"> of {t.name}</span>
                          </Link>
                          <Link href={`/admin/matches?team=${t.id}`} className={btn.ghost}>
                            Matches<span className="sr-only"> of {t.name}</span>
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
              <Pager page={page} size={SIZE} total={total} noun={total === 1 ? "team" : "teams"} href={(n) => withQuery(PATH, now, { page: n > 1 ? String(n) : undefined })} />
            </>
          )}
        </div>
      </Card>
    </>
  );
}
