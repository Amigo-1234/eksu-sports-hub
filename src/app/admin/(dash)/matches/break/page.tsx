import type { Metadata } from "next";
import { BreakDesk } from "@/components/admin/BreakDesk";
import { btn, Card, Field, PageTitle, selectCls } from "@/components/admin/ui";
import { listCompetitionOptions } from "@/lib/admin/data/competitions";
import { getLeagueBreak } from "@/lib/admin/data/league-break";
import { serverNow } from "@/lib/admin/time";

export const metadata: Metadata = { title: "Postpone and reschedule" };

export default async function BreakPage({ searchParams }: PageProps<"/admin/matches/break">) {
  const wanted = (await searchParams).competition;
  const competitions = await listCompetitionOptions();
  const chosen = competitions.find((c) => c.id === wanted);
  const data = chosen ? await getLeagueBreak(chosen.id) : null;
  return (
    <>
      <PageTitle title="Postpone and reschedule" back={{ href: "/admin/matches", label: "Fixtures" }} description="For a league break, bad weather or a new timetable: postpone several matches at once, then set their new dates." />
      <Card className="mb-6">
        <form className="flex flex-wrap items-end gap-3">
          <Field label="Competition" className="min-w-0 flex-1 basis-60">
            <select name="competition" defaultValue={chosen?.id ?? ""} required className={selectCls}>
              <option value="">Choose a competition</option>
              {competitions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <button className={btn.primary}>Show</button>
        </form>
        {data?.truncated && <p className="mt-3 text-sm font-semibold text-warn">Only the first 300 unplayed matches are shown.</p>}
      </Card>
      {chosen && data && <BreakDesk key={chosen.id} rows={data.rows} booked={data.booked} now={serverNow()} />}
    </>
  );
}
