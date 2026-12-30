import type { Metadata } from "next";
import Link from "next/link";
import { FilterForm } from "@/components/admin/FilterForm";
import { ActiveFilters, FilterSearch, FilterSelect, Pager, withQuery } from "@/components/admin/ListTools";
import { MatchTable } from "@/components/admin/MatchTable";
import { Menu } from "@/components/admin/Menu";
import { FIXTURE_TABS } from "@/components/admin/nav";
import { NavIcon } from "@/components/admin/NavIcon";
import { Tabs } from "@/components/admin/Tabs";
import { btn, Card, Empty, inputCls, PageTitle } from "@/components/admin/ui";
import { listCompetitionOptions } from "@/lib/admin/data/competitions";
import { pageMatches, STATUS_FILTERS } from "@/lib/admin/data/matches";
import { listVenues } from "@/lib/admin/data/reference";
import { listAssignableOperators } from "@/lib/admin/data/staff";
import { listTeamRefs } from "@/lib/admin/data/teams";
import { FIXTURE_VIEWS, fixtureView } from "@/lib/admin/fixture-views";
import { serverNow } from "@/lib/admin/time";
import { dateKey } from "@/lib/format";

export const metadata: Metadata = { title: "Fixtures" };

const PATH = "/admin/matches";
const SIZE = 25;
const UUID = /^[0-9a-f-]{36}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);
const uuid = (v: string | undefined) => (v && UUID.test(v) ? v : undefined);
const day = (v: string | undefined) => (v && DAY.test(v) ? v : undefined);

export default async function MatchesPage({ searchParams }: PageProps<"/admin/matches">) {
  const sp = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, one(v)]));
  const today = dateKey(serverNow());
  const view = fixtureView(sp);
  const v = FIXTURE_VIEWS[view];
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const operator = sp.operator === "no-primary" || uuid(sp.operator) ? sp.operator : undefined;
  const f = { q: sp.q?.slice(0, 60), competition: uuid(sp.competition), venue: uuid(sp.venue), operator, date: day(sp.date), team: uuid(sp.team) };
  const oldest = sp.sort ? sp.sort === "oldest" : v.ascending;
  const now = { view, ...f, sort: sp.sort === "oldest" || sp.sort === "newest" ? sp.sort : undefined };

  const [{ rows, total }, competitions, teams, venues, operators] = await Promise.all([
    pageMatches(
      { ...f, statuses: v.status ? STATUS_FILTERS[v.status] : undefined, from: f.date ?? (v.from === "today" ? today : undefined), to: f.date ?? (v.to === "today" ? today : undefined) },
      { page, size: SIZE, ascending: oldest },
    ),
    listCompetitionOptions(),
    listTeamRefs(),
    listVenues(),
    listAssignableOperators(),
  ]);
  const name = <T extends { id: string }>(list: T[], id: string | undefined, pick: (t: T) => string) => (id ? pick(list.find((x) => x.id === id) ?? ({} as T)) : "");
  const chips = [
    f.q && { label: `“${f.q}”`, key: "q" },
    f.date && { label: f.date, key: "date" },
    f.competition && { label: name(competitions, f.competition, (c) => c.short_name) || "Competition", key: "competition" },
    f.team && { label: name(teams, f.team, (t) => t.short_name) || "Team", key: "team" },
    f.venue && { label: name(venues, f.venue, (x) => x.short_name) || "Venue", key: "venue" },
    operator && { label: operator === "no-primary" ? "No primary operator" : (operators.find((o) => o.user_id === operator)?.display_name ?? "Operator"), key: "operator" },
  ].filter((c): c is { label: string; key: string } => !!c);

  return (
    <>
      <PageTitle
        title="Fixtures"
        actions={
          <Menu
            trigger={
              <>
                <NavIcon name="plus" size={16} /> Add fixture
              </>
            }
            triggerClass={btn.primary}
            items={[
              { href: `/admin/matches/new${f.competition ? `?competition=${f.competition}` : ""}`, label: "Fill in one fixture", hint: "Create, or create and add another", icon: "calendar" },
              { href: `/admin/matches/import${f.competition ? `?competition=${f.competition}` : ""}`, label: "From a message or poster", hint: "Paste WhatsApp text or add a picture", icon: "clipboard" },
            ]}
            footer={<p className="border-t border-line px-2.5 py-2 text-xs text-ink-muted">To copy a fixture, open it and choose More, then Duplicate.</p>}
          />
        }
      />
      <Tabs label="Fixture jobs" current={PATH} items={FIXTURE_TABS} />
      <Card>
        <nav aria-label="Which fixtures" className="mb-3 inline-flex max-w-full overflow-x-auto rounded-lg bg-subtle p-0.5">
          {Object.entries(FIXTURE_VIEWS).map(([key, x]) => (
            <Link
              key={key}
              href={withQuery(PATH, now, { view: key === "upcoming" ? undefined : key, sort: undefined, date: undefined })}
              aria-current={key === view ? "page" : undefined}
              className={`flex h-10 shrink-0 items-center rounded-md px-3 text-[13px] lg:h-7.5 ${key === view ? "bg-surface font-semibold shadow-[0_1px_2px_rgb(16_24_40/0.12)]" : "text-ink-muted hover:text-ink"}`}
            >
              {x.label}
            </Link>
          ))}
        </nav>
        <FilterForm action={PATH} label="Filter fixtures" values={{ q: f.q, competition: f.competition, venue: f.venue, operator, date: f.date }} keep={{ view, team: f.team, sort: now.sort }}>
          <FilterSearch value={f.q} placeholder="Team or competition" />
          <FilterSelect name="competition" value={f.competition} all="All competitions" options={competitions.map((c) => ({ value: c.id, label: c.name }))} className="w-[calc(50%-0.25rem)] sm:w-52" />
          <FilterSelect name="operator" value={operator} all="Any operator" options={[{ value: "no-primary", label: "No primary operator" }, ...operators.map((o) => ({ value: o.user_id, label: o.display_name }))]} />
          <FilterSelect name="venue" value={f.venue} all="Any venue" options={venues.map((x) => ({ value: x.id, label: x.short_name }))} className="w-[calc(50%-0.25rem)] sm:w-36" />
          <input type="date" name="date" aria-label="On one date" defaultValue={f.date} className={`${inputCls} w-[calc(50%-0.25rem)] sm:w-38`} />
        </FilterForm>
        <ActiveFilters chips={chips.map((c) => ({ label: c.label, href: withQuery(PATH, now, { [c.key]: undefined }) }))} clear={withQuery(PATH, {}, { view })} />
        <div className="mt-3">
          {rows.length === 0 ? (
            <Empty title={chips.length ? "No fixtures match these filters" : v.empty} action={page > 1 ? <Link href={withQuery(PATH, now, {})} className={btn.secondary}>First page</Link> : undefined} />
          ) : (
            <>
              <MatchTable rows={rows} sort={{ oldest, href: withQuery(PATH, now, { sort: oldest ? "newest" : "oldest" }) }} />
              <Pager page={page} size={SIZE} total={total} noun={total === 1 ? "fixture" : "fixtures"} href={(p) => withQuery(PATH, now, { page: p > 1 ? String(p) : undefined })} />
            </>
          )}
        </div>
      </Card>
    </>
  );
}
