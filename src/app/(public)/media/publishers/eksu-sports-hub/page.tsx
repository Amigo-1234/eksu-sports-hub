import type { Metadata } from "next";
import Image from "next/image";
import { MediaFeed } from "@/components/media/MediaFeed";
import { JsonLd } from "@/components/seo/JsonLd";
import { BackLink } from "@/components/ui/BackLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterChips } from "@/components/ui/FilterChips";
import { AlertIcon } from "@/components/ui/icons";
import { Pager } from "@/components/ui/Pager";
import { param } from "@/lib/filters";
import { listMedia } from "@/lib/media/public";
import { PLATFORM_PUBLISHER as PUBLISHER } from "@/lib/media/publisher";
import { listHref, pageCount, pageParam } from "@/lib/paging";
import { absoluteUrl, breadcrumbLd, SITE_URL } from "@/lib/seo";

const PAGE_SIZE = 10;
const TABS = [
  ["All posts", undefined],
  ["Videos", "videos"],
  ["Photos", "photos"],
] as const;

export async function generateMetadata({ searchParams }: PageProps<"/media/publishers/eksu-sports-hub">): Promise<Metadata> {
  const sp = await searchParams;
  const page = pageParam(sp.page);
  return {
    title: `${PUBLISHER.name}: official videos & photos${page > 1 ? ` — page ${page}` : ""}`,
    description: PUBLISHER.description,
    alternates: { canonical: param(sp.type) ? PUBLISHER.path : listHref(PUBLISHER.path, { page }) },
  };
}

/** EKSU Sports Hub's own publishing profile: what the platform itself has posted, newest first. */
export default async function PublisherPage({ searchParams }: PageProps<"/media/publishers/eksu-sports-hub">) {
  const sp = await searchParams;
  const page = pageParam(sp.page);
  const typeParam = param(sp.type);
  const type = typeParam === "videos" || typeParam === "photos" ? typeParam : undefined;
  const list = await listMedia({ publisher: "PLATFORM", kind: type === "videos" ? "VIDEO" : type === "photos" ? "PHOTOS" : undefined }, page, PAGE_SIZE);
  const href = (over: Record<string, string | number | undefined>) => listHref(PUBLISHER.path, { type, ...over });

  return (
    <div className="mx-auto max-w-[40rem]">
      <JsonLd
        data={[
          {
            "@type": "ProfilePage",
            url: absoluteUrl(PUBLISHER.path),
            name: `${PUBLISHER.name}: official media`,
            mainEntity: { "@id": `${SITE_URL}/#organization` },
          },
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Media", path: "/media" },
            { name: PUBLISHER.name, path: PUBLISHER.path },
          ]),
        ]}
      />
      <BackLink fallbackHref="/media" label="Media" />
      <header className="flex items-start gap-4 rounded-card border border-line bg-surface p-4 shadow-card">
        <Image src={PUBLISHER.logo} alt="" width={72} height={72} priority className="size-16 shrink-0 sm:size-[72px]" />
        <div className="min-w-0">
          <h1 className="font-display text-[28px] leading-none font-extrabold uppercase sm:text-[34px]">{PUBLISHER.name}</h1>
          <p className="mt-1.5 text-sm font-semibold text-brand-fg">{PUBLISHER.type}</p>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{PUBLISHER.description}</p>
        </div>
      </header>
      <div className="my-3">
        <FilterChips label="Post type" options={TABS.map(([label, v]) => ({ label, href: href({ type: v }), active: type === v }))} />
      </div>
      {list.items.length > 0 ? (
        <MediaFeed items={list.items} />
      ) : list.ok ? (
        <EmptyState
          title={page > 1 ? "No more posts" : type === "photos" ? "No photo galleries yet" : type === "videos" ? "No videos yet" : "No official posts yet"}
          description="Tournament films, highlights and galleries from EKSU Sports Hub will appear here."
          action={page > 1 || type ? { href: PUBLISHER.path, label: "All posts" } : { href: "/media", label: "Media Centre" }}
        />
      ) : (
        <EmptyState icon={<AlertIcon size={18} />} title="Media is temporarily unavailable" description="Scores, fixtures and news are not affected. Please check back shortly." />
      )}
      <Pager label="Post pages" page={page} pages={pageCount(list.total, PAGE_SIZE)} href={(p) => href({ page: p })} />
    </div>
  );
}
