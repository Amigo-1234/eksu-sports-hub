import type { Metadata } from "next";
import { LazyRoundUpStudio } from "@/components/admin/graphics/LazyStudio";
import { Card, PageTitle } from "@/components/admin/ui";
import { PERIODS, type PeriodId } from "@/lib/graphics/round-up";
import { roundUpRecord } from "@/lib/graphics/server";
import { FIXTURE_TABS } from "@/components/admin/nav";
import { Tabs } from "@/components/admin/Tabs";

export const metadata: Metadata = { title: "Round-up graphic" };

/** Weekend and weekly results or fixtures in one picture. */
export default async function RoundUpPage({ searchParams }: PageProps<"/admin/matches/round-up">) {
  const p = (await searchParams).period;
  const record = await roundUpRecord(typeof p === "string" && Object.hasOwn(PERIODS, p) ? (p as PeriodId) : "last-weekend");
  return (
    <>
      <PageTitle title="Round-up graphic" description="Results or fixtures of several matches, from the official record. Nothing is published until you share it yourself." />
      <Tabs label="Fixture jobs" current="/admin/matches/round-up" items={FIXTURE_TABS} />
      <Card>
        <LazyRoundUpStudio initial={record} />
      </Card>
    </>
  );
}
