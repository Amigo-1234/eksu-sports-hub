import type { Metadata } from "next";
import { FixtureImport } from "@/components/admin/FixtureImport";
import { PageTitle } from "@/components/admin/ui";
import { listCompetitionOptions } from "@/lib/admin/data/competitions";
import { listFixturesForImport } from "@/lib/admin/data/matches";
import { listVenues } from "@/lib/admin/data/reference";
import { listTeamRefs } from "@/lib/admin/data/teams";
import { serverNow } from "@/lib/admin/time";
import { aiMode } from "@/lib/ai/gemini";
import { Tabs } from "@/components/admin/Tabs";

export const metadata: Metadata = { title: "Add fixtures from a message or poster" };

const WAYS = [
  { href: "/admin/matches/new", label: "Fill in one fixture" },
  { href: "/admin/matches/import", label: "From a message or poster" },
];

export default async function ImportFixturesPage({ searchParams }: PageProps<"/admin/matches/import">) {
  const sp = await searchParams;
  const [competitions, teams, venues, existing] = await Promise.all([listCompetitionOptions(), listTeamRefs(), listVenues(), listFixturesForImport()]);
  const open = competitions.filter((c) => c.status !== "ARCHIVED");
  const preset = typeof sp.competition === "string" && open.some((c) => c.id === sp.competition) ? sp.competition : "";
  return (
    <>
      <PageTitle title="Add fixtures from a message or poster" back={{ href: "/admin/matches", label: "Fixtures" }} description="Paste a WhatsApp message, or use a poster or screenshot. You check every fixture before it is added." />
      <Tabs label="Ways to add fixtures" current="/admin/matches/import" items={WAYS} />
      <FixtureImport competitions={open} teams={teams} venues={venues} existing={existing} preset={preset} now={serverNow()} pictures={aiMode() !== "off"} />
    </>
  );
}
