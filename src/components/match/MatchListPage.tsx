import { DateStrip } from "@/components/competition/DateStrip";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterChips } from "@/components/ui/FilterChips";
import { CalendarIcon, ResultsIcon } from "@/components/ui/icons";
import { LinkTabs } from "@/components/ui/LinkTabs";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pager } from "@/components/ui/Pager";
import { getCompetitions, getMatchIndex, getMatchPage, getNow } from "@/lib/data";
import { competitionChips, param } from "@/lib/filters";
import { dateKey, formatLongDate } from "@/lib/format";
import { listHref, pageCount, pageParam } from "@/lib/paging";
import { MatchesByDate } from "./MatchList";

export type ListSearchParams = Record<string, string | string[] | undefined>;

const PAGE_SIZE = 30;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (d: string | undefined) => (d && DAY.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) ? d : null);

const TEXT = {
  upcoming: { base: "/fixtures", title: "Fixtures", subtitle: "Upcoming matches · times in WAT" },
  results: { base: "/results", title: "Results", subtitle: "Completed matches, most recent first" },
} as const;

/** The address search engines should index: each plain page is its own address; filters point to the full list. */
export function matchListCanonical(scope: "upcoming" | "results", sp: ListSearchParams): string {
  const { base } = TEXT[scope];
  return param(sp.competition) || param(sp.date) ? base : listHref(base, { page: pageParam(sp.page) });
}

/**
 * Fixtures and Results: 30 matches a page, filtered by competition and day.
 * Only the page shown is read from the database, so the size of the history
 * never affects speed. Everything is a link or a plain form.
 */
export async function MatchListPage({ scope, sp }: { scope: "upcoming" | "results"; sp: ListSearchParams }) {
  const { base, title, subtitle } = TEXT[scope];
  const [now, competitions, index] = await Promise.all([getNow(), getCompetitions(), getMatchIndex(scope)]);
  const selected = competitions.find((c) => c.id === param(sp.competition));
  const day = validDay(param(sp.date));
  const page = pageParam(sp.page);
  const { items, total } = await getMatchPage({ scope, competitionId: selected?.id, date: day ?? undefined }, page, PAGE_SIZE);
  const pages = pageCount(total, PAGE_SIZE);
  // Africa/Lagos dates with matches, nearest first (the index is already in list order).
  const days = [...new Set(index.filter((m) => !selected || m.competitionId === selected.id).map((m) => dateKey(m.kickoffAt)))].slice(0, 21);
  const href = (p: number) => listHref(base, { competition: selected?.id, date: day, page: p });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={title} subtitle={subtitle} />
      <div className="mb-3">
        <LinkTabs label="Matches" tabs={[{ href: "/fixtures", label: "Fixtures" }, { href: "/results", label: "Results" }]} />
      </div>
      <FilterChips label="Filter by competition" options={competitionChips(base, competitions, selected?.id, index)} />
      <div className="mt-3">
        <DateStrip base={base} days={days} selected={day} today={dateKey(now)} extra={selected ? `competition=${selected.id}` : ""} />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 px-1">
        <p className="text-[13px] text-ink-muted" role="status">
          {day ? `${formatLongDate(`${day}T12:00:00Z`)} · ` : ""}
          {total.toLocaleString("en-NG")} {total === 1 ? "match" : "matches"}
          {pages > 1 && <span className="max-sm:sr-only">{` · page ${Math.min(page, pages)} of ${pages}`}</span>}
        </p>
        {/* Any day in the archive, including ones too old for the strip. */}
        <form action={base} className="flex shrink-0 items-center gap-1.5">
          {selected && <input type="hidden" name="competition" value={selected.id} />}
          <input
            type="date"
            name="date"
            defaultValue={day ?? ""}
            required
            aria-label="Go to date"
            className="h-9 rounded-full border border-line-strong bg-surface px-3 text-[16px] text-ink-muted sm:text-[13px]"
          />
          <button type="submit" className="h-9 rounded-full border border-line-strong bg-surface px-3.5 text-[13px] font-semibold hover:border-ink-faint">
            Go
          </button>
        </form>
      </div>
      <div className="mt-3">
        {items.length > 0 ? (
          <MatchesByDate matches={items} serverNow={now} />
        ) : page > 1 ? (
          <EmptyState title="No more matches" description="This page is past the end of the list." action={{ href: href(1), label: "First page" }} />
        ) : scope === "results" ? (
          <EmptyState
            icon={<ResultsIcon size={18} />}
            title={day ? "No results on this day" : "No results yet"}
            description={selected ? `No ${selected.name} matches have finished${day ? " on this day" : " yet"}.` : "Completed matches appear here after full-time."}
            action={selected || day ? { href: "/results", label: "Show all results" } : { href: "/fixtures", label: "See upcoming fixtures" }}
          />
        ) : (
          <EmptyState
            icon={<CalendarIcon size={18} />}
            title={day ? "No fixtures on this day" : "No upcoming fixtures"}
            description={selected ? `Nothing scheduled for the ${selected.name}${day ? " on this day" : " yet"}.` : "No matches are scheduled yet. Check back soon."}
            action={selected || day ? { href: "/fixtures", label: "Show all fixtures" } : { href: "/results", label: "See recent results" }}
          />
        )}
      </div>
      <Pager label={`${title} pages`} page={page} pages={pages} href={href} />
    </div>
  );
}
