import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Gallery } from "@/components/media/Gallery";
import { MediaByline, MediaGrid, PostVideo } from "@/components/media/MediaCards";
import { FanZone } from "@/components/fan/FanZone";
import { NewsShare } from "@/components/news/NewsShare";
import { JsonLd } from "@/components/seo/JsonLd";
import { BackLink } from "@/components/ui/BackLink";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { getPastMatch, getPlayerLinks, getTeams } from "@/lib/data";
import { categoryLabel, videoProvider } from "@/lib/media/core";
import { getMediaBySlug, relatedMedia } from "@/lib/media/public";
import { absoluteUrl, breadcrumbLd, SITE_NAME, SITE_URL, teamPath } from "@/lib/seo";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });

/* The same for everyone: kept and served straight away, rebuilt at most every 5 minutes or after an editor's change. */
export const dynamic = "force-static";
export const revalidate = 300;
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/media/[slug]">): Promise<Metadata> {
  const item = await getMediaBySlug((await params).slug);
  if (!item) return { title: "Media not found", robots: { index: false } };
  const description = (item.description || `${item.kind === "VIDEO" ? "Video" : "Photos"}: ${item.title}${item.team ? ` — ${item.team.name}` : ""}. EKSU Sports Hub Media Centre.`).slice(0, 160);
  const image = item.videoId ? videoProvider(item.videoProvider)?.thumbnail(item.videoId) : item.photos[0]?.src;
  return {
    title: item.title,
    description,
    alternates: { canonical: `/media/${item.slug}` },
    openGraph: {
      type: item.kind === "VIDEO" ? "video.other" : "article",
      title: item.title,
      description,
      url: `/media/${item.slug}`,
      images: image ? [{ url: image }] : undefined,
      videos: item.video ? [{ url: item.video.src, type: "video/mp4", width: item.video.width, height: item.video.height }] : undefined,
    },
    twitter: { card: "summary_large_image", title: item.title, description, images: image ? [image] : undefined },
  };
}

export default async function MediaItemPage({ params }: PageProps<"/media/[slug]">) {
  const item = await getMediaBySlug((await params).slug);
  if (!item) notFound();
  const [related, players, match, teams] = await Promise.all([
    relatedMedia(item),
    item.playerIds.length ? getPlayerLinks() : null,
    item.matchId ? getPastMatch(item.matchId).catch(() => null) : null,
    getTeams().catch(() => []),
  ]);
  const team = teams.find((t) => t.id === item.teamId) ?? null;
  const platform = item.publisher === "PLATFORM";
  const about = item.taggedTeamIds.flatMap((id) => teams.find((t) => t.id === id) ?? []);
  const tagged = (players ? item.playerIds.map((id) => players.byId.get(id)).filter((p) => p != null) : []) as { player: { name: string }; path: string }[];
  const url = `/media/${item.slug}`;
  const vp = videoProvider(item.videoProvider);

  const ld: Record<string, unknown>[] = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "Media", path: "/media" },
      { name: item.title, path: url },
    ]),
    item.kind === "VIDEO"
      ? {
          "@type": "VideoObject",
          name: item.title,
          description: item.description || item.title,
          thumbnailUrl: item.photos[0] ? [item.photos[0].src] : vp && item.videoId ? [vp.thumbnail(item.videoId)] : [],
          uploadDate: item.publishedAt,
          ...(item.video
            ? { contentUrl: item.video.src, ...(item.video.duration ? { duration: `PT${Math.round(item.video.duration)}S` } : {}) }
            : vp && item.videoId
              ? { embedUrl: vp.embedUrl(item.videoId).split("?")[0], contentUrl: vp.watchUrl(item.videoId) }
              : {}),
          url: absoluteUrl(url),
          publisher: { "@id": `${SITE_URL}/#organization` },
        }
      : {
          "@type": "ImageGallery",
          name: item.title,
          description: item.description || item.title,
          url: absoluteUrl(url),
          datePublished: item.publishedAt,
          publisher: { "@id": `${SITE_URL}/#organization` },
          image: item.photos.slice(0, 20).map((p) => ({ "@type": "ImageObject", contentUrl: p.src, caption: p.caption ?? p.alt, width: p.width, height: p.height, ...(item.credit ? { creditText: item.credit } : {}) })),
        },
  ];

  return (
    <article className="mx-auto max-w-[61rem] space-y-5">
      <JsonLd data={ld} />
      <div>
        <BackLink fallbackHref="/media" label="Media" />
        <MediaByline platform={platform} team={team} name={item.team?.name}>
          <time dateTime={item.publishedAt}>{DATE.format(new Date(item.publishedAt))}</time>
          {!platform && ` · ${categoryLabel(item.category)}`}
          {!platform && item.kind === "PHOTOS" ? ` · ${item.photos.length} photo${item.photos.length === 1 ? "" : "s"}` : ""}
        </MediaByline>
        <h1 className="mt-3 font-display text-[30px] leading-[1.06] font-extrabold text-balance sm:text-[42px]">{item.title}</h1>
      </div>

      {item.kind === "VIDEO" ? <PostVideo item={item} priority /> : <Gallery photos={item.photos} title={item.title} />}

      {item.description && <p className="max-w-prose text-[17px] leading-relaxed whitespace-pre-line">{item.description}</p>}
      <NewsShare url={absoluteUrl(url)} title={item.title} />

      <dl className="flex flex-wrap gap-x-6 gap-y-3 rounded-card border border-line bg-surface p-4 text-sm">
        {item.team && (
          <div>
            <dt className="text-xs font-bold text-ink-muted uppercase">Team</dt>
            <dd>
              <Link href={teamPath({ id: item.team.id, slug: item.team.slug ?? undefined })} className="font-semibold text-brand-fg hover:underline">
                {item.team.name}
              </Link>
            </dd>
          </div>
        )}
        {about.length > 0 && (
          <div>
            <dt className="text-xs font-bold text-ink-muted uppercase">Teams</dt>
            <dd className="flex flex-wrap gap-x-3">
              {about.map((t) => (
                <Link key={t.id} href={teamPath(t)} className="font-semibold text-brand-fg hover:underline">
                  {t.name}
                </Link>
              ))}
            </dd>
          </div>
        )}
        {match && (
          <div>
            <dt className="text-xs font-bold text-ink-muted uppercase">Match</dt>
            <dd>
              <Link href={`/matches/${match.id}`} className="font-semibold text-brand-fg hover:underline">
                {match.homeTeam.name} v {match.awayTeam.name}
              </Link>
            </dd>
          </div>
        )}
        {item.competition && (
          <div>
            <dt className="text-xs font-bold text-ink-muted uppercase">Competition</dt>
            <dd>
              <Link href={`/competitions/${item.competition.id}`} className="font-semibold text-brand-fg hover:underline">
                {item.competition.name}
              </Link>
            </dd>
          </div>
        )}
        {tagged.length > 0 && (
          <div>
            <dt className="text-xs font-bold text-ink-muted uppercase">Players</dt>
            <dd className="flex flex-wrap gap-x-2">
              {tagged.map((p) => (
                <Link key={p.path} href={p.path} className="font-semibold text-brand-fg hover:underline">
                  {p.player.name}
                </Link>
              ))}
            </dd>
          </div>
        )}
        <div>
          <dt className="text-xs font-bold text-ink-muted uppercase">Credit</dt>
          <dd>{item.credit || (!platform && item.team ? `${item.team.name} media` : SITE_NAME)}</dd>
        </div>
        {item.kind === "VIDEO" && vp && item.videoId && (
          <div>
            <dt className="text-xs font-bold text-ink-muted uppercase">Watch on</dt>
            <dd>
              <a href={vp.watchUrl(item.videoId)} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-fg hover:underline">
                {vp.label}
              </a>
            </dd>
          </div>
        )}
      </dl>

      <FanZone kind="media" id={item.id} />

      {related.length > 0 && (
        <section aria-labelledby="related-media" className="pt-3">
          <SectionHeader id="related-media" title="More media" href="/media" linkLabel="All media" />
          <MediaGrid items={related} />
        </section>
      )}
    </article>
  );
}
