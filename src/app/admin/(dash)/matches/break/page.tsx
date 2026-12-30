import type { Metadata } from "next";
import { BreakDesk } from "@/components/admin/BreakDesk";
import { Card, Empty, PageTitle } from "@/components/admin/ui";
import { listCompetitionOptions } from "@/lib/admin/data/competitions";
import { getLeagueBreak } from "@/lib/admin/data/league-break";
import { serverNow } from "@/lib/admin/time";
import { FIXTURE_TABS } from "@/components/admin/nav";
import { Tabs } from "@/components/admin/Tabs";
import { FilterForm } from "@/components/admin/FilterForm";
import { FilterSelect } from "@/components/admin/ListTools";

export const metadata: Metadata = { title: "Postpone and reschedule" };

export default async function BreakPage({ searchParams }: PageProps<"/admin/matches/break">) {
  const wanted = (await searchParams).competition;
  const competitions = await listCompetitionOptions();
  const chosen = competitions.find((c) => c.id === wanted);
  const data = chosen ? await getLeagueBreak(chosen.id) : null;
  return (
    <>
      <PageTitle title="Postpone and reschedule" description="For a league break, bad weather or a new timetable: postpone several matches at once, then set their new dates." />
      <Tabs label="Fixture jobs" current="/admin/matches/break" items={FIXTURE_TABS} />
      <Card className="mb-4">
        <FilterForm action="/admin/matches/break" label="Choose a competition" values={{ competition: chosen?.id }}>
          <FilterSelect name="competition" value={chosen?.id} all="Choose a competition" options={competitions.map((c) => ({ value: c.id, label: c.name }))} className="w-full sm:w-96" />
        </FilterForm>
        {data?.truncated && <p className="mt-3 text-sm font-semibold text-warn">Only the first 300 unplayed matches are shown.</p>}
      </Card>
      {!chosen && (
        <Card>
          <Empty title="Choose a competition to see its unplayed matches">Nothing changes until you tick matches and confirm.</Empty>
        </Card>
      )}
      {chosen && data && <BreakDesk key={chosen.id} rows={data.rows} booked={data.booked} now={serverNow()} />}
    </>
  );
}
