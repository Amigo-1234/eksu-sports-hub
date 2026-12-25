import type { Metadata } from "next";
import Link from "next/link";
import { AutoplaySwitch } from "@/components/media/autoplay";
import { MediaPost } from "@/components/media/MediaCards";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterChips } from "@/components/ui/FilterChips";
import { AlertIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pager } from "@/components/ui/Pager";
import { getMatchRefs, getTeams } from "@/lib/data";
import { param } from "@/lib/filters";
import { featuredMedia, listMedia, mediaFacets, type MediaFilter } from "@/lib/media/public";
import { listHref, pageCount, pageParam } from "@/lib/paging";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const uuid = (v: string | undefined) => (v && UUID.test(v) ? v : undefined);
/** Posts are tall: ten to a page keeps a page light. */
const PAGE_SIZE = 10;

export async function generateMetadata({ searchParams }: PageProps<"/media">): Promise<Metadata> {
  const sp = await searchParams;
  const page = pageParam(sp.page);
  const filtered = param(sp.type) || param(sp.team) || param(sp.competition);
  return {
    title: page > 1 ? `Media Centre — page ${page}` : "Media Centre — EKSU sports videos & photos",
    description: "Match highlights, interviews and photo galleries from EKSU football: teams, competitions and matchdays.",
    alternates: { canonical: filtered ? "/media" : listHref("/media", { page }) },
  };
}

/** Media Centre: a feed of published videos and photo sets from teams, newest first, with filters. */
export default async function MediaPage({ searchParams }: PageProps<"/media">) {
  const sp = await searchParams;
  const page = pageParam(sp.page);
  const typeParam = param(sp.type);
  const type = typeParam === "videos" || typeParam === "photos" ? typeParam : undefined;
  const filter: MediaFilter = { kind: type === "videos" ? "VIDEO" : type === "photos" ? "PHOTOS" : undefined, teamId: uuid(param(sp.team)), competitionId: uuid(param(sp.competition)) };
  const filtered = Boolean(filter.kind || filter.teamId || filter.competitionId);
  const [list, featured, facets, teams] = await Promise.all([
    listMedia(filter, page, PAGE_SIZE),
    !filtered && page === 1 ? featuredMedia() : null,
    mediaFacets(),
    getTeams().catch(() => []),
  ]);
  const posts = featured ? [featured, ...list.items.filter((i) => i.id !== featured.id)] : list.items;
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const refs = await getMatchRefs(posts.flatMap((p) => (p.matchId ? [p.matchId] : [])));
  const matchName = (id: string | null) => {
    const r = id ? refs.get(id) : undefined;
    const [home, away] = r ? [teamById.get(r.homeTeamId), teamById.get(r.awayTeamId)] : [];
    return home && away ? `${home.shortName} v ${away.shortName}` : null;
  };
  const href = (over: Record<string, string | number | undefined>) => listHref("/media", { type, team: filter.teamId, competition: filter.competitionId, ...over });
  const select = "h-11 w-full min-w-0 rounded-xl border border-line-strong bg-surface px-3 text-[16px] lg:text-sm";

  return (
    <div className="mx-auto max-w-[40rem] lg:max-w-[61rem]">
      <PageHeader title="Media Centre" subtitle="Highlights, interviews and matchday photos from EKSU teams" />
      <div className="lg:grid lg:grid-cols-[minmax(0,40rem)_18rem] lg:items-start lg:gap-8">
        <aside aria-label="Filter media" className="mb-3 lg:sticky lg:top-20 lg:order-2 lg:mb-0 lg:rounded-card lg:border lg:border-line lg:bg-surface lg:p-4">
          <FilterChips
            label="Media type"
            options={(
              [
                ["All", undefined],
                ["Videos", "videos"],
                ["Photos", "photos"],
              ] as const
            ).map(([label, v]) => ({ label, href: href({ type: v }), active: type === v }))}
          />
          {(facets.teams.length > 1 || facets.competitions.length > 1) && (
            <form action="/media" className="mt-2 flex items-center gap-2 lg:flex-col lg:items-stretch">
              {type && <input type="hidden" name="type" value={type} />}
              {facets.teams.length > 1 && (
                <select name="team" defaultValue={filter.teamId ?? ""} aria-label="Team" className={select}>
                  <option value="">All teams</option>
                  {facets.teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}
              {facets.competitions.length > 1 && (
                <select name="competition" defaultValue={filter.competitionId ?? ""} aria-label="Competition" className={select}>
                  <option value="">All competitions</option>
                  {facets.competitions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
              <span className="flex shrink-0 items-center gap-2">
                <button type="submit" className="h-11 flex-1 rounded-xl bg-ink px-4 text-sm font-bold text-surface">
                  Apply
                </button>
                {filtered && (
                  <Link href="/media" className="inline-flex h-11 items-center px-1 text-sm font-semibold text-ink-muted hover:underline">
                    Clear
                  </Link>
                )}
              </span>
            </form>
          )}
          <div className="mt-2 hidden lg:block">
            <AutoplaySwitch />
          </div>
        </aside>

        <section aria-label="Latest media" className="lg:order-1">
          {posts.length === 0 ? (
            list.ok ? (
              <EmptyState
                title={page > 1 ? "No more posts" : filtered ? "Nothing matches these filters" : "No photos or videos yet"}
                description="Highlights, interviews and photo galleries from teams will appear here."
                action={filtered || page > 1 ? { href: "/media", label: "All media" } : { href: "/news", label: "Latest news" }}
              />
            ) : (
              <EmptyState icon={<AlertIcon size={18} />} title="Media is temporarily unavailable" description="Scores, fixtures and news are not affected. Please check back shortly." />
            )
          ) : (
            <div className="space-y-3 sm:space-y-5">
              {posts.map((p, i) => (
                <MediaPost key={p.id} item={p} team={p.teamId ? (teamById.get(p.teamId) ?? null) : null} match={matchName(p.matchId)} priority={i === 0} pinned={p.id === featured?.id} />
              ))}
            </div>
          )}
          <Pager label="Media pages" page={page} pages={pageCount(list.total, PAGE_SIZE)} href={(p) => href({ page: p })} />
        </section>
      </div>
    </div>
  );
}
