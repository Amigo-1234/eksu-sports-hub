import type { Metadata } from "next";
import { ResultsDesk } from "@/components/admin/ResultsDesk";
import { Card, PageTitle } from "@/components/admin/ui";
import { listPendingResults, phase10Ready } from "@/lib/admin/data/results";
import { serverNow } from "@/lib/admin/time";
import { FIXTURE_TABS } from "@/components/admin/nav";
import { Tabs } from "@/components/admin/Tabs";

export const metadata: Metadata = { title: "Enter missing results" };

/** Fixtures that are over by the fixture list and have no result. */
export default async function ResultsPage() {
  const [{ rows, truncated }, quiet] = await Promise.all([listPendingResults(), phase10Ready()]);
  return (
    <>
      <PageTitle
        title="Enter missing results"
        description={`${rows.length}${truncated ? "+" : ""} fixture${rows.length === 1 ? "" : "s"} should be over and ${rows.length === 1 ? "has" : "have"} no result. Saving updates the table and the public site.`}
      />
      <Tabs label="Fixture jobs" current="/admin/matches/results" items={FIXTURE_TABS} />
      {!quiet && rows.length > 0 && (
        <Card className="mb-4">
          <p className="font-semibold">A database update is needed before older results can be saved here.</p>
          <p className="mt-1 text-sm text-ink-muted">Without it, every old result would send followers a “Full time” alert. Run 20261230230000_player_photos_quiet_results.sql in Supabase, then reload this page.</p>
        </Card>
      )}
      <ResultsDesk rows={rows} quiet={quiet} now={serverNow()} />
    </>
  );
}
