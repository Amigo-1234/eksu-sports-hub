import type { Metadata } from "next";
import Link from "next/link";
import { FilterForm } from "@/components/admin/FilterForm";
import { ActiveFilters, FilterSearch, FilterSelect, Notice, Pager, withQuery } from "@/components/admin/ListTools";
import { NavIcon } from "@/components/admin/NavIcon";
import { Tabs } from "@/components/admin/Tabs";
import { Badge, btn, Card, Empty, PageTitle, TableWrap, td, th } from "@/components/admin/ui";
import { newsAiStatus, pageNews, type NewsView } from "@/lib/admin/data/news";
import { formatWatDateTime, serverNow } from "@/lib/admin/time";
import { NEWS_CATEGORIES } from "@/lib/news/feed";

export const metadata: Metadata = { title: "Newsroom" };

const PATH = "/admin/news";
const SIZE = 30;
const VIEWS: { key: NewsView; label: string }[] = [
  { key: "draft", label: "Drafts" },
  { key: "auto", label: "Automatic reports" },
  { key: "scheduled", label: "Scheduled" },
  { key: "published", label: "Published" },
];

export default async function AdminNewsPage({ searchParams }: PageProps<"/admin/news">) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim().slice(0, 60) : "") || undefined;
  const view = VIEWS.find((v) => v.key === str("status"))?.key;
  const category = Object.hasOwn(NEWS_CATEGORIES, str("category") ?? "") ? str("category") : undefined;
  const page = Math.max(1, Math.floor(Number(str("page"))) || 1);
  const query = { status: view, category, q: str("q") };
  const [{ rows, total, counts }, ai] = await Promise.all([pageNews({ view, category, q: query.q }, page, SIZE), newsAiStatus()]);
  const now = serverNow();
  const chips = [query.q && { label: `“${query.q}”`, key: "q" }, category && { label: NEWS_CATEGORIES[category as keyof typeof NEWS_CATEGORIES], key: "category" }].filter((c): c is { label: string; key: string } => !!c);
  return (
    <>
      <PageTitle
        title="Newsroom"
        description="Stories written here. A few older stories are kept in the site's code and are not listed."
        actions={
          <Link href="/admin/news/new" className={btn.primary}>
            <NavIcon name="plus" size={16} /> Write a story
          </Link>
        }
      />
      <Tabs
        label="Story status"
        current={view ? `${PATH}?status=${view}` : PATH}
        items={[{ href: PATH, label: "All stories", count: counts.all }, ...VIEWS.filter((v) => counts[v.key] > 0 || v.key === view || v.key === "draft").map((v) => ({ href: `${PATH}?status=${v.key}`, label: v.label, count: counts[v.key] }))]}
      />
      {counts.auto > 0 && view !== "auto" && (
        <Notice tone="warn" action={<Link href={`${PATH}?status=auto`} className={btn.small}>Check them</Link>}>
          {counts.auto} automatic match report{counts.auto === 1 ? " is" : "s are"} waiting. Written from the official record at full time.
        </Notice>
      )}
      <Card>
        <FilterForm action={PATH} label="Filter stories" values={{ q: query.q, category }} keep={{ status: view }}>
          <FilterSearch value={query.q} placeholder="Headline" />
          <FilterSelect name="category" value={category} all="All categories" options={Object.entries(NEWS_CATEGORIES).map(([value, label]) => ({ value, label }))} />
        </FilterForm>
        <ActiveFilters chips={chips.map((c) => ({ label: c.label, href: withQuery(PATH, query, { [c.key]: undefined }) }))} clear={withQuery(PATH, {}, { status: view })} />
        <div className="mt-3">
          {rows.length === 0 ? (
            <Empty title={chips.length || view ? "No stories here" : "No stories yet"} action={<Link href="/admin/news/new" className={btn.secondary}>Write a story</Link>} />
          ) : (
            <>
              <TableWrap label="Stories">
                <table className="w-full min-w-[44rem]">
                  <thead>
                    <tr className="border-b border-line">
                      <th className={th}>Headline</th>
                      <th className={th}>Category</th>
                      <th className={th}>Status</th>
                      <th className={th}>Published</th>
                      <th className={th}>
                        <span className="sr-only">Shortcuts</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((p) => {
                      const scheduled = p.status === "PUBLISHED" && !!p.published_at && Date.parse(p.published_at) > now;
                      return (
                        <tr key={p.id} className="hover:bg-subtle">
                          <td className={`${td} max-w-[34rem]`}>
                            <Link href={`/admin/news/${p.id}`} className="font-semibold break-words text-brand-fg hover:underline">
                              {p.title}
                            </Link>
                            {(p.pinned || p.created_by === null) && (
                              <span className="block text-xs text-ink-muted">{[p.pinned && "Featured", p.created_by === null && "Written automatically"].filter(Boolean).join(", ")}</span>
                            )}
                          </td>
                          <td className={td}>{NEWS_CATEGORIES[p.category as keyof typeof NEWS_CATEGORIES] ?? p.category}</td>
                          <td className={td}>{p.status === "DRAFT" ? <Badge tone="warn">Draft</Badge> : scheduled ? <Badge tone="brand">Scheduled</Badge> : <Badge tone="ok">Published</Badge>}</td>
                          <td className={`${td} whitespace-nowrap text-[13px] tabular-nums`}>{p.status === "DRAFT" ? <span className="text-ink-muted">Edited {formatWatDateTime(p.updated_at)}</span> : formatWatDateTime(p.published_at)}</td>
                          <td className={`${td} text-right whitespace-nowrap`}>
                            <Link href={p.status === "DRAFT" || scheduled ? `/admin/news/${p.id}/preview` : `/news/${p.slug}`} target={p.status === "DRAFT" || scheduled ? undefined : "_blank"} className={btn.ghost}>
                              {p.status === "DRAFT" || scheduled ? "Preview" : "View ↗"}
                              <span className="sr-only"> {p.title}</span>
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TableWrap>
              <Pager page={page} size={SIZE} total={total} noun={total === 1 ? "story" : "stories"} href={(n) => withQuery(PATH, query, { page: n > 1 ? String(n) : undefined })} />
            </>
          )}
        </div>
      </Card>
      <p className="mt-3 text-[13px] text-ink-muted">
        {ai.mode === "off"
          ? "The AI writer is not set up (no GEMINI_API_KEY). Writing by hand works as usual."
          : `AI writer${ai.mode === "mock" ? " (test stand-in)" : ""}: you have used ${ai.usedToday} of ${ai.adminDailyLimit} requests today; the site ${ai.siteToday} of ${ai.siteDailyLimit}. ${ai.last30Days} in the last 30 days.`}
      </p>
    </>
  );
}
