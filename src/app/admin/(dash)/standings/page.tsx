import type { Metadata } from "next";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { btn, Card, Empty, PageTitle } from "@/components/admin/ui";
import { recomputeStandings } from "@/lib/admin/actions/competitions";
import { listCompetitionOptions } from "@/lib/admin/data/competitions";
import { getStandings } from "@/lib/admin/data/standings";
import { formatWatDateTime } from "@/lib/admin/time";
import { FilterForm } from "@/components/admin/FilterForm";
import { FilterSelect } from "@/components/admin/ListTools";
import { StandingsTable } from "@/components/admin/StandingsTable";

export const metadata: Metadata = { title: "Standings" };

/** Read-only tables computed by the database from full-time results. */
export default async function StandingsPage({ searchParams }: PageProps<"/admin/standings">) {
  const sp = await searchParams;
  const competitions = await listCompetitionOptions();
  const compId = typeof sp.competition === "string" && competitions.some((c) => c.id === sp.competition) ? sp.competition : competitions[0]?.id;
  const comp = competitions.find((c) => c.id === compId);
  const rows = compId ? await getStandings(compId) : [];
  const groups = comp?.stages.flatMap((s) => s.groups.map((g) => ({ ...g, stage: s.name }))) ?? [];
  const groupFilter = groups.some((g) => g.id === sp.group) ? String(sp.group) : "";
  const tables = groups.length
    ? groups.filter((g) => !groupFilter || g.id === groupFilter).map((g) => ({ title: `${g.stage} — ${g.name}`, rows: rows.filter((r) => r.group_id === g.id) }))
    : [{ title: "League table", rows }];
  const ungrouped = groups.length ? rows.filter((r) => !r.group_id) : [];
  if (ungrouped.length && !groupFilter) tables.push({ title: "Not in a group", rows: ungrouped });
  const updated = rows.reduce<string | null>((max, r) => (!max || r.updated_at > max ? r.updated_at : max), null);

  return (
    <>
      <PageTitle title="Standings" description="Computed from full-time results using the competition's points and tie-breaker settings. Cells are not editable: fix results through event corrections." />
      <Card className="mb-4">
        <FilterForm action="/admin/standings" label="Choose a table" values={{ competition: compId, group: groupFilter }}>
          <FilterSelect name="competition" value={compId} all="Choose a competition" options={competitions.map((c) => ({ value: c.id, label: `${c.name} (${c.season})` }))} className="w-full sm:w-80" />
          {groups.length > 0 && <FilterSelect name="group" value={groupFilter} all="All groups" options={groups.map((g) => ({ value: g.id, label: `${g.stage}, ${g.name}` }))} className="w-full sm:w-56" />}
        </FilterForm>
        {comp && (
          <ActionForm action={recomputeStandings} className="mt-3 flex flex-wrap items-center gap-3">
            <input type="hidden" name="competition_id" value={comp.id} />
            <Submit className={btn.secondary} pendingLabel="Recomputing…">
              Recompute standings
            </Submit>
            <span className="text-xs text-ink-muted">Last computed: {formatWatDateTime(updated)}</span>
          </ActionForm>
        )}
      </Card>
      {!comp ? (
        <Card>
          <Empty title="No competitions yet" />
        </Card>
      ) : (
        <div className="space-y-4">
          {tables.map((t) => (
            <Card key={t.title} title={t.title}>
              {t.rows.length === 0 ? (
                <Empty title="No results yet">Rows appear once matches reach full-time.</Empty>
              ) : (
                <StandingsTable label={t.title} rows={t.rows} />
              )}
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
