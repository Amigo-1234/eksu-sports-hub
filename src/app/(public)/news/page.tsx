import type { Metadata } from "next";
import { NewsLead, NewsRow, NewsTile } from "@/components/news/NewsTiles";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterChips } from "@/components/ui/FilterChips";
import { AlertIcon, NewsIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pager } from "@/components/ui/Pager";
import { SectionSwitch } from "@/components/ui/SectionSwitch";
import { param } from "@/lib/filters";
import { NEWS_CATEGORIES, type NewsCategory } from "@/lib/news/feed";
import { getNews, NEWS_PAGE_SIZE } from "@/lib/news/source";
import { listHref, pageCount, pageParam } from "@/lib/paging";

/** Filter chips: the feed's own categories, in reading order. */
const FILTERS: { key: NewsCategory; label: string }[] = [
  { key: "MATCH_REPORT", label: "Match reports" },
  { key: "PLAYER_SPOTLIGHT", label: "Players" },
  { key: "TEAM_UPDATE", label: "Teams" },
  { key: "COMPETITION", label: "Competitions" },
  { key: "INTERVIEW", label: "Interviews" },
];

const categoryOf = (v: string | undefined) => (v && v in NEWS_CATEGORIES ? (v as NewsCategory) : null);

export async function generateMetadata({ searchParams }: PageProps<"/news">): Promise<Metadata> {
  const sp = await searchParams;
  const page = pageParam(sp.page);
  return {
    title: page > 1 ? `Sports News — page ${page}` : "Sports News",
    description: "EKSU sports news — match reports, player spotlights, team updates and competition news.",
    alternates: { canonical: categoryOf(param(sp.category)) ? "/news" : listHref("/news", { page }) },
  };
}

/** Sports News: lead story, latest stories and category filters; newest first, 12 per page. */
export default async function NewsPage({ searchParams }: PageProps<"/news">) {
  const sp = await searchParams;
  const page = pageParam(sp.page);
  const category = categoryOf(param(sp.category));
  const { status, items, hasMore, total } = await getNews({ page, category });

  // The first page of the full list opens with a lead story and the next five beside it.
  const lead = page === 1 && !category ? (items.find((i) => i.featured) ?? items[0]) : undefined;
  const others = items.filter((i) => i !== lead);
  const side = lead ? others.slice(0, 5) : [];
  const grid = lead ? others.slice(5) : others;
  const href = (p: number) => listHref("/news", { category, page: p });

  return (
    <div>
      <SectionSwitch active="news" />
      <PageHeader title="News" subtitle="Match reports, player updates and competition news from EKSU sport" />
      <FilterChips
        label="News categories"
        options={[{ label: "All", href: "/news", active: !category }, ...FILTERS.map((f) => ({ label: f.label, href: listHref("/news", { category: f.key }), active: f.key === category }))]}
      />
      <div className="mt-3">
        {items.length === 0 ? (
          status === "unavailable" ? (
            <EmptyState
              icon={<AlertIcon size={18} />}
              title="News is temporarily unavailable"
              description="Live scores, fixtures and results are not affected. Please check back shortly."
              action={{ href: "/", label: "Back to scores" }}
            />
          ) : (
            <EmptyState
              icon={<NewsIcon size={18} />}
              title={page > 1 ? "No more stories" : category ? "Nothing in this category yet" : "No stories published yet"}
              description="Match reports, player updates and competition news will appear here."
              action={{ href: "/news", label: "Latest news" }}
            />
          )
        ) : (
          <>
            {lead && (
              <div className="grid gap-x-6 gap-y-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <NewsLead item={lead} />
                {side.length > 0 && (
                  <div className="divide-y divide-line lg:-mt-3">
                    {side.map((i) => (
                      <NewsRow key={i.id} item={i} as="h2" />
                    ))}
                  </div>
                )}
              </div>
            )}
            {grid.length > 0 && (
              <ul className={`grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 ${lead ? "mt-3 border-t border-line pt-5" : ""}`}>
                {grid.map((i) => (
                  <li key={i.id}>
                    <NewsTile item={i} as="h2" />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      <Pager label="News pages" page={page} pages={total === undefined ? page + (hasMore ? 1 : 0) : pageCount(total, NEWS_PAGE_SIZE)} href={href} />
    </div>
  );
}
