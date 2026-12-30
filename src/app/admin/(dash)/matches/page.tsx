import type { Metadata } from "next";
import Link from "next/link";
import { MatchTable } from "@/components/admin/MatchTable";
import { btn, Card, Empty, Field, inputCls, PageTitle, selectCls } from "@/components/admin/ui";
import { listCompetitionOptions } from "@/lib/admin/data/competitions";
import { listMatches } from "@/lib/admin/data/matches";
import { listVenues } from "@/lib/admin/data/reference";
import { listAssignableOperators } from "@/lib/admin/data/staff";
import { listTeamRefs } from "@/lib/admin/data/teams";
import { dateKey } from "@/lib/format";
import { serverNow } from "@/lib/admin/time";
import type { MatchFilters } from "@/lib/admin/types";

export const metadata: Metadata = { title: "Fixtures / Matches" };

const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

export default async function MatchesPage({ searchParams }: PageProps<"/admin/matches">) {
  const sp = await searchParams;
  const today = dateKey(serverNow());
  const when = one(sp.when);
  const f: MatchFilters = {
    date: when === "today" ? today : one(sp.date),
    from: when === "upcoming" ? today : one(sp.from),
    to: one(sp.to),
    competition: one(sp.competition),
    status: one(sp.status),
    team: one(sp.team),
    venue: one(sp.venue),
    operator: one(sp.operator),
  };
  const filtered = Object.values(f).some(Boolean);
  // Default view: what's coming up, then the last two weeks (newest first). "All" shows everything.
  const overview = !filtered && when !== "all";
  const twoWeeksAgo = dateKey(serverNow() - 14 * 86_400_000);
  const yesterday = dateKey(serverNow() - 86_400_000);
  const [{ rows, truncated }, recent, competitions, teams, venues, operators] = await Promise.all([
    listMatches(overview ? { from: today } : f, overview ? 60 : 200),
    overview ? listMatches({ from: twoWeeksAgo, to: yesterday }, 60) : Promise.resolve(null),
    listCompetitionOptions(),
    listTeamRefs(),
    listVenues(),
    listAssignableOperators(),
  ]);
  const quick: [string, string][] = [
    ["This week", ""],
    ["Today", "?when=today"],
    ["Upcoming", "?when=upcoming&status=scheduled"],
    ["Live", "?status=live"],
    ["No primary operator", "?when=upcoming&status=scheduled&operator=no-primary"],
    ["Postponed", "?status=postponed"],
    ["Results", "?status=ft"],
    ["All", "?when=all"],
  ];
  const currentQuery = Object.entries(sp)
    .filter(([, v]) => typeof v === "string" && v)
    .map(([k, v]) => `${k}=${v}`)
    .join("&");

  return (
    <>
      <PageTitle
        title="Fixtures / Matches"
        description="All times in campus time (WAT)."
        actions={
          <>
            <Link href="/admin/matches/break" className={btn.secondary}>
              Postpone several
            </Link>
            <Link href="/admin/matches/results" className={btn.secondary}>
              Enter missing results
            </Link>
            <Link href="/admin/matches/scorers" className={btn.secondary}>
              Name missing scorers
            </Link>
            <Link href="/admin/matches/round-up" className={btn.secondary}>
              Round-up graphic
            </Link>
            <Link href="/admin/matches/attention" className={btn.secondary}>
              Records needing attention
            </Link>
            <Link href="/admin/matches/import" className={btn.secondary}>
              Add from a message or poster
            </Link>
            <Link href="/admin/matches/new" className={btn.primary}>
              New fixture
            </Link>
          </>
        }
      />
      <Card className="mb-6">
        <nav aria-label="Quick filters" className="mb-3 flex flex-wrap gap-2">
          {quick.map(([label, q]) => {
            const active = q.replace(/^\?/, "") === currentQuery;
            return (
              <Link
                key={label}
                href={`/admin/matches${q}`}
                aria-current={active ? "page" : undefined}
                className={active ? `${btn.small} border-brand-700! bg-brand-700! text-white!` : btn.small}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Date">
            <input type="date" name="date" defaultValue={f.date} className={inputCls} />
          </Field>
          <Field label="Competition">
            <select name="competition" defaultValue={f.competition ?? ""} className={selectCls}>
              <option value="">All</option>
              {competitions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Status">
            <select name="status" defaultValue={f.status ?? ""} className={selectCls}>
              <option value="">All</option>
              <option value="scheduled">Scheduled</option>
              <option value="live">Live (1H / HT / 2H)</option>
              <option value="ht">Half-time</option>
              <option value="ft">Full-time</option>
              <option value="postponed">Postponed</option>
              <option value="cancelled">Cancelled</option>
              <option value="abandoned">Abandoned</option>
            </select>
          </Field>
          <Field label="Team">
            <select name="team" defaultValue={f.team ?? ""} className={selectCls}>
              <option value="">All</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Venue">
            <select name="venue" defaultValue={f.venue ?? ""} className={selectCls}>
              <option value="">All</option>
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.short_name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Operator assignment">
            <select name="operator" defaultValue={f.operator ?? ""} className={selectCls}>
              <option value="">Any</option>
              <option value="no-primary">No primary operator</option>
              <option value="none">No operators at all</option>
              {operators.map((o) => (
                <option key={o.user_id} value={o.user_id}>
                  {o.display_name}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-end gap-2 sm:col-span-2">
            <button className={btn.primary}>Apply filters</button>
            {filtered && (
              <Link href="/admin/matches" className={btn.secondary}>
                Clear
              </Link>
            )}
          </div>
        </form>
      </Card>
      {overview ? (
        <div className="space-y-6">
          <Card title={`Coming up · ${rows.length}${truncated ? "+" : ""}`} description="From today, soonest first.">
            {rows.length === 0 ? <Empty title="Nothing scheduled from today" /> : <MatchTable rows={rows} />}
          </Card>
          <Card title={`Last two weeks · ${recent?.rows.length ?? 0}`} description="Newest first. Use Results or All for older matches.">
            {!recent || recent.rows.length === 0 ? <Empty title="No matches in the last two weeks" /> : <MatchTable rows={[...recent.rows].reverse()} />}
          </Card>
        </div>
      ) : (
        <Card title={`${rows.length}${truncated ? "+" : ""} fixture${rows.length === 1 ? "" : "s"}`} description={truncated ? "Showing the first 200 — narrow the filters to see more." : undefined}>
          {rows.length === 0 ? <Empty title="No fixtures match these filters" /> : <MatchTable rows={rows} />}
        </Card>
      )}
    </>
  );
}
