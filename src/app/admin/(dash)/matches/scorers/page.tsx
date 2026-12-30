import type { Metadata } from "next";
import { ScorersDesk } from "@/components/admin/ScorersDesk";
import { PageTitle } from "@/components/admin/ui";
import { listOpenScorers } from "@/lib/admin/data/scorers";
import { FIXTURE_TABS } from "@/components/admin/nav";
import { Tabs } from "@/components/admin/Tabs";

export const metadata: Metadata = { title: "Name missing scorers" };

export default async function ScorersPage() {
  const { matches, truncated } = await listOpenScorers();
  const goals = matches.reduce((n, m) => n + m.goals.length, 0);
  return (
    <>
      <PageTitle
        title="Name missing scorers"
        description={`${goals}${truncated ? "+" : ""} goal${goals === 1 ? "" : "s"} in ${matches.length} match${matches.length === 1 ? "" : "es"} without a named scorer. Top scorers, player pages and graphics follow what you save.`}
      />
      <Tabs label="Fixture jobs" current="/admin/matches/scorers" items={FIXTURE_TABS} />
      <ScorersDesk matches={matches} />
    </>
  );
}
