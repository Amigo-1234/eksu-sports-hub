import type { Metadata } from "next";
import Link from "next/link";
import { OrphansForm } from "@/components/admin/MediaForms";
import { Badge, btn, Card, Empty, PageTitle } from "@/components/admin/ui";
import { mediaInbox, type InboxCount } from "@/lib/admin/data/media";
import { formatWatDateTime } from "@/lib/admin/time";
import { categoryLabel, MEDIA_KIND_LABEL, MEDIA_STATUS_LABEL, type MediaStatus } from "@/lib/media/core";
import { PLATFORM_PUBLISHER } from "@/lib/media/publisher";
import { signedUrls } from "@/lib/media/desk-data";
import { MEDIA_TABS } from "@/components/admin/nav";
import { Tabs } from "@/components/admin/Tabs";

export const metadata: Metadata = { title: "Media Centre" };

const TABS: { key: string; label: string }[] = [
  { key: "INBOX", label: "To review" },
  { key: "OFFICIAL", label: "My official posts" },
  { key: "OFFICIAL_VIDEOS", label: "Official videos" },
  { key: "CHANGES_REQUESTED", label: "Changes requested" },
  { key: "APPROVED", label: "Approved" },
  { key: "PUBLISHED", label: "Published" },
  { key: "DRAFT", label: "Drafts" },
  { key: "REJECTED", label: "Rejected" },
  { key: "REMOVED", label: "Removed" },
  { key: "", label: "All" },
];

const TONE: Record<MediaStatus, "ok" | "warn" | "bad" | "brand" | "muted" | "neutral"> = {
  DRAFT: "muted", SUBMITTED: "brand", UNDER_REVIEW: "brand", CHANGES_REQUESTED: "warn", APPROVED: "ok", PUBLISHED: "ok", REJECTED: "bad", REMOVED: "bad",
};

export default async function MediaInbox({ searchParams }: PageProps<"/admin/media">) {
  const sp = await searchParams;
  const tab = typeof sp.status === "string" && TABS.some((t) => t.key === sp.status) ? sp.status : "INBOX";
  const page = Math.max(1, Number(sp.page) || 1);
  const { counts, items, hasMore } = await mediaInbox(tab, page);
  const thumbs = await signedUrls(items.map((i) => i.cover ?? "").filter(Boolean), 1800);
  const count = (k: string) => (k === "INBOX" ? (counts.SUBMITTED ?? 0) + (counts.UNDER_REVIEW ?? 0) : k ? (counts[k as InboxCount] ?? 0) : (Object.keys(MEDIA_STATUS_LABEL) as MediaStatus[]).reduce((a, s) => a + (counts[s] ?? 0), 0));
  const href = (k: string, p = 1) => `/admin/media?status=${k}${p > 1 ? `&page=${p}` : ""}`;

  return (
    <>
      <PageTitle
        title="Media Centre"
        description="Post as EKSU Sports Hub, and review what team media representatives send in."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/media/new" className={btn.primary}>
              New media post
            </Link>
          </div>
        }
      />
      <Tabs label="Media pages" current="/admin/media" items={MEDIA_TABS} />
      <nav aria-label="Which posts" className="mb-3 flex flex-wrap items-center gap-1.5">
        {TABS.filter((t) => t.key === tab || t.key === "INBOX" || t.key === "" || count(t.key) > 0).map((t) => (
          <Link
            key={t.key || "all"}
            href={href(t.key)}
            aria-current={t.key === tab ? "page" : undefined}
            className={`inline-flex h-11 items-center gap-1.5 rounded-md px-2.5 text-[13px] lg:h-8 ${t.key === tab ? "bg-brand-100 font-semibold text-brand-700" : "text-ink-muted hover:bg-line/60 hover:text-ink"}`}
          >
            {t.label}
            <span className="text-xs tabular-nums">{count(t.key)}</span>
          </Link>
        ))}
      </nav>
      <Card>
        {items.length === 0 ? (
          <Empty title={tab === "INBOX" ? "Nothing waiting for review" : "Nothing here"} action={tab.startsWith("OFFICIAL") ? <Link href="/admin/media/new" className={btn.primary}>Create post</Link> : undefined} />
        ) : (
          <ul className="divide-y divide-line">
            {items.map((i) => {
              const cover = i.video_id ? `https://i.ytimg.com/vi/${i.video_id}/mqdefault.jpg` : i.cover ? thumbs[i.cover] : null;
              return (
                <li key={i.id}>
                  <Link href={`/admin/media/${i.id}`} className="flex items-center gap-3 py-2 hover:bg-subtle">
                    <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-subtle text-[10px] font-bold text-ink-faint">
                      {/* eslint-disable-next-line @next/next/no-img-element -- signed preview */}
                      {cover ? <img src={cover} alt="" className="size-full object-cover" /> : MEDIA_KIND_LABEL[i.kind]}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 font-semibold">{i.title || "Untitled"}</span>
                      <span className="block text-xs text-ink-muted">
                        {MEDIA_KIND_LABEL[i.kind]} · {categoryLabel(i.category)}
                        {i.kind === "PHOTOS" ? ` · ${i.photos} photo${i.photos === 1 ? "" : "s"}` : ""}
                        {` · ${i.publisher === "PLATFORM" ? PLATFORM_PUBLISHER.name : (i.team_name ?? "No team")}`}
                      </span>
                      <span className="block text-xs text-ink-faint">
                        {i.created_by_name ?? "Unknown"} · {formatWatDateTime(i.submitted_at ?? i.updated_at)}
                      </span>
                    </span>
                    <Badge tone={TONE[i.status]}>{MEDIA_STATUS_LABEL[i.status]}</Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {(page > 1 || hasMore) && (
          <div className="mt-3 flex justify-between">
            {page > 1 ? <Link className={btn.small} href={href(tab, page - 1)}>Newer</Link> : <span />}
            {hasMore && <Link className={btn.small} href={href(tab, page + 1)}>Older</Link>}
          </div>
        )}
      </Card>
      <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-ink-muted">
        <OrphansForm />
        <span>Deletes photos and videos uploaded more than 2 days ago that were never saved in a post.</span>
      </div>
    </>
  );
}
