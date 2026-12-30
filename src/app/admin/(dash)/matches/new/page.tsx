import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { FixtureFields } from "@/components/admin/FixtureFields";
import { btn, Card, Empty, PageTitle } from "@/components/admin/ui";
import { createFixture } from "@/lib/admin/actions/matches";
import { listCompetitionOptions } from "@/lib/admin/data/competitions";
import { listVenues } from "@/lib/admin/data/reference";
import { getMatchRow } from "@/lib/admin/data/matches";
import { listTeamRefs } from "@/lib/admin/data/teams";
import type { FixtureValues } from "@/components/admin/FixtureFields";
import { toWatInput } from "@/lib/admin/time";
import { Tabs } from "@/components/admin/Tabs";

export const metadata: Metadata = { title: "New fixture" };

const WAYS = [
  { href: "/admin/matches/new", label: "Fill in one fixture" },
  { href: "/admin/matches/import", label: "From a message or poster" },
];

export default async function NewFixturePage({ searchParams }: PageProps<"/admin/matches/new">) {
  const sp = await searchParams;
  const [competitions, teams, venues] = await Promise.all([listCompetitionOptions(), listTeamRefs(), listVenues()]);
  const open = competitions.filter((c) => c.status !== "ARCHIVED");
  const preset = typeof sp.competition === "string" && open.some((c) => c.id === sp.competition) ? sp.competition : undefined;
  // "Duplicate fixture": copy competition, stage, group, round, venue and kick-off from another match; teams are chosen fresh.
  const from = typeof sp.from === "string" && /^[0-9a-f-]{36}$/i.test(sp.from) ? await getMatchRow(sp.from) : null;
  const copy = from && open.some((c) => c.id === from.competition_id) ? from : null;
  const initial: FixtureValues = copy
    ? {
        competition_id: copy.competition_id,
        stage_id: copy.stage_id,
        group_id: copy.group_id,
        round_label: copy.round_label ?? undefined,
        venue_id: copy.venue_id,
        scheduled_at: toWatInput(copy.scheduled_at),
      }
    : { competition_id: preset };
  return (
    <>
      <PageTitle
        title="New fixture"
        back={{ href: "/admin/matches", label: "Fixtures" }}
        description={copy ? `Copied from ${copy.home.short_name} v ${copy.away.short_name}: competition, stage, group, round, venue and kick-off. Choose the teams and check the time.` : undefined}
      />
      <Tabs label="Ways to add fixtures" current="/admin/matches/new" items={WAYS} />
      <Card className="max-w-4xl">
        {open.length === 0 ? (
          <Empty title="Create a competition first" action={<Link href="/admin/competitions/new" className={btn.primary}>New competition</Link>} />
        ) : (
          <ActionForm action={createFixture} guard>
            <FixtureFields competitions={open} teams={teams} venues={venues} initial={initial} />
            <div className="mt-5 flex flex-wrap gap-2">
              <Submit className={btn.primary} name="another" value="0">
                Create fixture
              </Submit>
              <Submit className={btn.secondary} name="another" value="1">
                Create and add another
              </Submit>
            </div>
          </ActionForm>
        )}
      </Card>
    </>
  );
}
