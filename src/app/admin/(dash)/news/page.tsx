import type { Metadata } from "next";
import Link from "next/link";
import { Badge, btn, Card, Empty, PageTitle } from "@/components/admin/ui";
import { listNewsPosts, newsAiStatus } from "@/lib/admin/data/news";
import { formatWatDateTime, serverNow } from "@/lib/admin/time";

export const metadata: Metadata = { title: "News" };

export default async function AdminNewsPage() {
  const [posts, ai] = await Promise.all([listNewsPosts(), newsAiStatus()]);
  const waiting = posts.filter((p) => p.status === "DRAFT" && p.created_by === null && p.category === "MATCH_REPORT").length;
  const now = serverNow();
  return (
    <>
      <PageTitle
        title="News"
        description="Sports News published from the dashboard. Stories published in code also appear on the site."
        actions={<Link href="/admin/news/new" className={btn.primary}>✦ New story (AI Newsroom)</Link>}
      />
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
        <span className="font-bold">AI Newsroom</span>
        {ai.mode === "off" ? (
          <span className="text-ink-muted">Not set up (no GEMINI_API_KEY). Manual stories work as usual.</span>
        ) : (
          <>
            <span>{ai.mode === "mock" ? "Mock mode (test stand-in)" : `Gemini · ${ai.model}`}</span>
            <span>
              You today: <b>{ai.usedToday}</b>/{ai.adminDailyLimit}
            </span>
            <span>
              Site today: <b>{ai.siteToday}</b>/{ai.siteDailyLimit}
            </span>
            <span className="text-ink-muted">Last 30 days: {ai.last30Days} requests</span>
          </>
        )}
      </div>
      {waiting > 0 && (
        <p className="mb-3 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm">
          <b>{waiting} automatic match report{waiting === 1 ? " is" : "s are"} ready.</b> Written from the official match record at full time: check, add photos if you like, then publish.
        </p>
      )}
      <Card>
        {posts.length === 0 ? (
          <Empty title="No stories yet" action={<Link href="/admin/news/new" className={btn.primary}>Write the first story</Link>} />
        ) : (
          <ul className="divide-y divide-line">
            {posts.map((p) => {
              const scheduled = p.status === "PUBLISHED" && p.published_at && new Date(p.published_at).getTime() > now;
              return (
                <li key={p.id}>
                  <Link href={`/admin/news/${p.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 hover:bg-subtle">
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold break-words">{p.title}</span>
                      <span className="block text-sm text-ink-muted">
                        {p.published_at ? formatWatDateTime(p.published_at) : "Not published"} · /news/{p.slug}
                      </span>
                    </span>
                    {p.created_by === null && p.category === "MATCH_REPORT" && <Badge tone="neutral">Auto report</Badge>}
                    {p.pinned && <Badge tone="brand">Featured</Badge>}
                    {p.status === "DRAFT" ? <Badge tone="muted">Draft</Badge> : scheduled ? <Badge tone="warn">Scheduled</Badge> : <Badge tone="ok">Published</Badge>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
