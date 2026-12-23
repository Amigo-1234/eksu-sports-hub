import type { Metadata } from "next";
import Link from "next/link";
import { MediaGrid, MediaHero } from "@/components/media/MediaCards";
import { EmptyState } from "@/components/ui/EmptyState";
import { AlertIcon } from "@/components/ui/icons";
import { featuredMedia, listMedia, mediaFacets, type MediaFilter } from "@/lib/media/public";

export const metadata: Metadata = {
  title: "Media Centre — EKSU sports videos & photos",
  description: "Match highlights, interviews and photo galleries from EKSU football: teams, competitions and matchdays.",
  alternates: { canonical: "/media" },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Media Centre: published videos and photo galleries, newest first, 18 per page, filterable. */
export default async function MediaPage({ searchParams }: PageProps<"/media">) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(one(sp.page) ?? "1", 10) || 1);
  const type = one(sp.type);
  const kind = type === "videos" ? "VIDEO" : type === "photos" ? "PHOTOS" : undefined;
  const team = one(sp.team);
  const comp = one(sp.competition);
  const filter: MediaFilter = { kind, teamId: team && UUID.test(team) ? team : undefined, competitionId: comp && UUID.test(comp) ? comp : undefined };
  const filtered = Boolean(filter.kind || filter.teamId || filter.competitionId);
  const [{ items, hasMore, ok }, featured, facets] = await Promise.all([listMedia(filter, page), !filtered && page === 1 ? featuredMedia() : null, mediaFacets()]);
  const rest = featured ? items.filter((i) => i.id !== featured.id) : items;

  const href = (over: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const merged = { type, team: filter.teamId, competition: filter.competitionId, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) q.set(k, v);
    const s = q.toString();
    return s ? `/media?${s}` : "/media";
  };
  const chip = (active: boolean) =>
    `inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap transition-colors ${active ? "border-ink bg-ink text-surface" : "border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink"}`;

  return (
    <div className="space-y-5 pt-4">
      <header className="border-b-[3px] border-ink pb-2">
        <h1 className="font-display text-[34px] leading-none font-extrabold tracking-[0.01em] uppercase sm:text-[42px]">Media</h1>
        <p className="mt-1 text-sm text-ink-muted">Highlights, interviews and matchday photos from EKSU football.</p>
      </header>

      <nav aria-label="Media type" className="-mx-3 overflow-x-auto px-3 [scrollbar-width:none]">
        <ul className="flex w-max gap-2">
          {[
            ["All", undefined],
            ["Videos", "videos"],
            ["Photos", "photos"],
          ].map(([label, v]) => (
            <li key={label}>
              <Link href={href({ type: v, page: undefined })} aria-current={type === v || (!type && !v) ? "page" : undefined} className={chip(type === v || (!type && !v))}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {(facets.teams.length > 1 || facets.competitions.length > 1) && (
        <form action="/media" className="flex flex-wrap gap-2" aria-label="Filter media">
          {type && <input type="hidden" name="type" value={type} />}
          {facets.competitions.length > 1 && (
            <select name="competition" defaultValue={filter.competitionId ?? ""} aria-label="Competition" className="h-10 min-w-0 flex-1 rounded-xl border border-line-strong bg-surface px-3 text-sm sm:flex-none">
              <option value="">All competitions</option>
              {facets.competitions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          {facets.teams.length > 1 && (
            <select name="team" defaultValue={filter.teamId ?? ""} aria-label="Team" className="h-10 min-w-0 flex-1 rounded-xl border border-line-strong bg-surface px-3 text-sm sm:flex-none">
              <option value="">All teams</option>
              {facets.teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          <button type="submit" className="h-10 rounded-xl bg-ink px-4 text-sm font-bold text-surface">
            Filter
          </button>
          {filtered && (
            <Link href="/media" className="inline-flex h-10 items-center px-2 text-sm font-semibold text-ink-muted underline">
              Clear
            </Link>
          )}
        </form>
      )}

      {featured && <MediaHero item={featured} />}

      {rest.length === 0 && !featured ? (
        ok ? (
          <EmptyState title={filtered ? "No media matches these filters" : "No media published yet"} description="Highlights, interviews and photo galleries from teams will appear here." action={filtered ? { href: "/media", label: "All media" } : { href: "/news", label: "Latest news" }} />
        ) : (
          <EmptyState icon={<AlertIcon size={18} />} title="Media is temporarily unavailable" description="Scores, fixtures and news are not affected. Please check back shortly." />
        )
      ) : (
        <section aria-labelledby="latest-media">
          <h2 id="latest-media" className="sr-only">
            Latest media
          </h2>
          <MediaGrid items={rest} priorityCount={featured ? 0 : 3} />
        </section>
      )}

      {(page > 1 || hasMore) && (
        <nav aria-label="Media pages" className="flex justify-between">
          {page > 1 ? (
            <Link href={href({ page: page > 2 ? String(page - 1) : undefined })} className="inline-flex h-10 items-center rounded-full border border-line-strong px-4 text-sm font-semibold">
              Newer
            </Link>
          ) : (
            <span />
          )}
          {hasMore && (
            <Link href={href({ page: String(page + 1) })} className="inline-flex h-10 items-center rounded-full border border-line-strong px-4 text-sm font-semibold">
              Older
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
