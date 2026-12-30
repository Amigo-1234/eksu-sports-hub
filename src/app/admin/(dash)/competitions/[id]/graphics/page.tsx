import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LazyCompetitionStudio } from "@/components/admin/graphics/LazyStudio";
import { Card, PageTitle } from "@/components/admin/ui";
import { competitionRecord } from "@/lib/graphics/server";

export const metadata: Metadata = { title: "Competition graphics" };

/** League table and top-scorer pictures from the official standings and scorer list. */
export default async function CompetitionGraphicsPage({ params, searchParams }: PageProps<"/admin/competitions/[id]/graphics">) {
  const { id } = await params;
  const record = await competitionRecord(id);
  if (!record) notFound();
  return (
    <>
      <PageTitle title="Create graphics" back={{ href: `/admin/competitions/${id}`, label: record.name }} description="Filled from the official records. Nothing is published until you share it yourself." />
      <Card>
        <LazyCompetitionStudio initial={record} start={(await searchParams).show === "scorers" ? "scorers" : "table"} />
      </Card>
    </>
  );
}
