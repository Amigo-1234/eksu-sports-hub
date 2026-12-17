import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import crest from "../../../../../public/brand/eksu-crest-192.png";
import { FanZone } from "@/components/fan/FanZone";
import { NewsShare } from "@/components/news/NewsShare";
import { StoryBody } from "@/components/news/StoryBody";
import { CategoryTag, NewsTile } from "@/components/news/NewsTiles";
import { BackLink } from "@/components/ui/BackLink";
import { DownloadIcon } from "@/components/ui/icons";
import { formatLongDate } from "@/lib/format";
import { matchHref } from "@/lib/match";
import { allStories, findStory } from "@/lib/news/dashboard";
import { storyItem } from "@/lib/news/source";
import { siteOrigin } from "@/lib/site-url";
import { JsonLd } from "@/components/seo/JsonLd";
import { absoluteUrl, breadcrumbLd, SITE_NAME, SITE_URL } from "@/lib/seo";
import { getPlayerLinks } from "@/lib/data";
import { mentionedPlayers } from "@/lib/players";
import { previewImage } from "@/lib/news/preview-image";

export async function generateMetadata({ params }: PageProps<"/news/[id]">): Promise<Metadata> {
  const s = await findStory((await params).id);
  if (!s) return { title: "Story not found" };
  const img = s.image;
  // Share previews get a 1,200 px copy, not the full-size photo (see preview-image.ts).
  const preview = img ? previewImage(img) : null;
  const title = s.seoTitle || s.headline;
  const description = s.seoDescription || s.summary;
  return {
    title,
    description,
    alternates: { canonical: `/news/${s.id}` },
    openGraph: {
      type: "article",
      url: `/news/${s.id}`,
      title,
      description,
      publishedTime: s.publishedAt,
      ...(img && preview ? { images: [{ url: preview.url, width: preview.width, height: preview.height, alt: img.alt }] } : {}),
    },
    twitter: { card: img ? "summary_large_image" : "summary", title, description, ...(preview ? { images: [preview.url] } : {}) },
  };
}

/** Saves the original photo (same-origin file, so the browser downloads it). */
function DownloadPhoto({
  src,
  slug,
  compact = false,
  className = "",
}: {
  src: string;
  slug: string;
  compact?: boolean;
  className?: string;
}) {
  const name = `eksu-sports-hub-${slug}-${src.split("/").pop()}`;
  return (
    <a
      href={src}
      download={name}
      aria-label={compact ? "Download photo" : undefined}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full bg-black/65 text-xs font-bold text-white backdrop-blur-sm transition-colors hover:bg-black/80 ${
        compact ? "size-9" : "h-9 px-3"
      } ${className}`}
    >
      <DownloadIcon size={compact ? 16 : 15} />
      {!compact && (
        <>
          Download<span className="sr-only"> photo</span>
        </>
      )}
    </a>
  );
}

const timeOf = (iso: string) =>
  new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" }).format(new Date(iso));

/** A Sports News story published on EKSU Sports Hub. */
export default async function StoryPage({ params }: PageProps<"/news/[id]">) {
  const { id } = await params;
  const s = await findStory(id);
  if (!s) notFound();
  const img = s.image;

  const url = `${await siteOrigin()}/news/${s.id}`;
  const words = s.body.join(" ").split(/\s+/).length;
  const minutes = Math.max(1, Math.round(words / 200));
  const related = (await allStories())
    .filter((r) => r.id !== s.id)
    .sort((a, b) => Number(b.matchId === s.matchId && !!s.matchId) - Number(a.matchId === s.matchId && !!s.matchId))
    .slice(0, 3)
    .map(storyItem);
  const mentions = mentionedPlayers(await getPlayerLinks(), [s.headline, s.summary, ...s.body].join(" "));

  return (
    <div className="sm:pt-4">
      <JsonLd
        data={[
          {
            "@type": "NewsArticle",
            headline: s.headline.slice(0, 110),
            description: s.summary,
            datePublished: s.publishedAt,
            mainEntityOfPage: absoluteUrl(`/news/${s.id}`),
            image: [s.image, ...s.gallery].filter((i) => i !== null).map((i) => absoluteUrl(i.src)),
            author: s.author
              ? { "@type": "Person", name: s.author }
              : { "@type": "Organization", name: `${SITE_NAME} desk`, url: SITE_URL },
            publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL, logo: { "@type": "ImageObject", url: absoluteUrl("/brand/eksu-crest-192.png") } },
            articleSection: s.category,
            ...(mentions.length ? { mentions: mentions.map((m) => ({ "@type": "Person", name: m.name, url: absoluteUrl(m.href) })) } : {}),
          },
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Sports News", path: "/news" },
            { name: s.headline, path: `/news/${s.id}` },
          ]),
        ]}
      />
      <article aria-labelledby="story-title">
        {img ? (
          <>
        {/* Hero: the full photo edge to edge (never cropped), with the headline set on it. */}
        <header className="relative isolate -mx-3 overflow-hidden bg-ink text-white sm:mx-0 sm:rounded-card">
          {/* Wide screens: a blurred copy fills the sides around a tall photo. */}
          <Image
            src={img.src}
            alt=""
            aria-hidden="true"
            fill
            sizes="100vw"
            className="-z-10 hidden scale-110 object-cover opacity-60 blur-2xl sm:block"
          />
          <Image
            src={img.src}
            alt={img.alt}
            width={img.width}
            height={img.height}
            priority
            sizes="(min-width: 768px) 48rem, 100vw"
            className="block h-auto w-full sm:mx-auto sm:max-h-[85vh] sm:w-auto"
          />
          <span className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/55 to-transparent" aria-hidden="true" />
          <div className="absolute top-2 left-3 sm:top-4 sm:left-5">
            <BackLink fallbackHref="/news" label="News" tone="onDark" className="mb-0" />
          </div>
          <DownloadPhoto src={img.src} slug={s.id} className="absolute top-3 right-3 sm:top-5 sm:right-5" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pt-20 pb-4 sm:px-6 sm:pb-6">
            <div className="mx-auto max-w-3xl space-y-2">
              <CategoryTag category={s.category} tone="onImage" />
              <h1
                id="story-title"
                className="font-display text-[30px] leading-[1.02] font-extrabold tracking-[0.003em] text-balance drop-shadow-[0_2px_8px_rgb(0_0_0/0.5)] sm:text-[46px]"
              >
                {s.headline}
              </h1>
            </div>
          </div>
        </header>
        <p className="mx-auto mt-2 max-w-3xl text-xs leading-snug text-ink-faint">
          {img.caption ?? img.alt}
          {s.imageCredit && <span className="text-ink-muted"> · Photo: {s.imageCredit}</span>}
        </p>
          </>
        ) : (
          <header className="relative isolate -mx-3 overflow-hidden bg-gradient-to-br from-brand-800 via-brand-700 to-brand-600 text-white sm:mx-0 sm:rounded-card">
            {/* No photo (published from the dashboard): a branded header with the headline. */}
            <Image src={crest} alt="" aria-hidden="true" width={260} height={260} className="absolute -right-10 -bottom-12 -z-10 opacity-30 mix-blend-multiply sm:right-6" />
            <div className="px-3 pt-3 sm:px-5 sm:pt-4">
              <BackLink fallbackHref="/news" label="News" tone="onDark" className="mb-0" />
            </div>
            <div className="mx-auto max-w-3xl space-y-2 px-3 pt-8 pb-6 sm:px-6 sm:pt-12 sm:pb-8">
              <CategoryTag category={s.category} tone="onImage" />
              <h1 id="story-title" className="font-display text-[30px] leading-[1.02] font-extrabold tracking-[0.003em] text-balance sm:text-[46px]">
                {s.headline}
              </h1>
            </div>
          </header>
        )}
        <p className="mx-auto mt-4 max-w-3xl text-[17px] leading-relaxed font-medium text-ink-muted">{s.summary}</p>

        <div className="mx-auto max-w-3xl">
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-full border border-line bg-surface">
                <Image src={crest} alt="" width={24} height={24} />
              </span>
              <span className="text-sm leading-tight">
                <span className="block font-bold">{s.author ?? "EKSU Sports Hub"}</span>
                <span className="text-ink-faint">
                  <time dateTime={s.publishedAt}>
                    {formatLongDate(s.publishedAt)} · {timeOf(s.publishedAt)}
                  </time>{" "}
                  · {minutes} min read
                </span>
              </span>
            </div>
            <NewsShare url={url} title={s.headline} />
          </div>

          <StoryBody paragraphs={s.body} mentions={mentions} />
          {s.id === "vc-cup-2026-2027-official-group-stage-draw" && (
            <p className="mt-5 rounded-xl border border-amber-300/30 bg-amber-50/70 p-4 text-sm font-semibold text-ink">
              Follow the tournament on the <Link href="/competitions/d3b85d22-d8f9-4dbd-ae86-6f33d18367ae" className="text-brand-fg underline underline-offset-2">official VC Cup competition page</Link> for published fixtures, results and standings.
            </p>
          )}
          {s.id === "social-sciences-first-to-join-vc-cup-2026-2027" && (
            <p className="mt-5 rounded-xl border border-amber-300/30 bg-amber-50/70 p-4 text-sm font-semibold text-ink">
              See the groups and follow the tournament on the <Link href="/competitions/d3b85d22-d8f9-4dbd-ae86-6f33d18367ae" className="text-brand-fg underline underline-offset-2">official VC Cup competition page</Link>.
            </p>
          )}

          <div className="mt-6 border-t border-line pt-5">
            <FanZone kind="news" id={s.id} />
          </div>

          {s.matchId && (
            <Link
              href={matchHref(s.matchId)}
              className="mt-6 flex items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-3.5 font-bold shadow-card hover:border-brand-300 hover:bg-brand-50"
            >
              <span>Match centre: details, line-ups and live score</span>
              <span aria-hidden="true" className="text-brand-fg">
                →
              </span>
            </Link>
          )}

          {s.gallery.length > 0 && (
            <section aria-labelledby="story-photos" className="mt-8">
              <h2 id="story-photos" className="mb-3 font-display text-xl font-extrabold tracking-wide uppercase">
                Photos
              </h2>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {s.gallery.map((g) => (
                  <figure key={g.src} className="min-w-0">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-subtle">
                      <Image src={g.src} alt={g.alt} fill sizes="(min-width: 640px) 16rem, 50vw" className="object-cover" />
                      <DownloadPhoto src={g.src} slug={s.id} compact className="absolute right-1.5 bottom-1.5" />
                    </div>
                    <figcaption className="mt-1 line-clamp-2 text-[11px] leading-snug text-ink-faint">{g.caption ?? g.alt}</figcaption>
                  </figure>
                ))}
              </div>
              {s.imageCredit && <p className="mt-2 text-xs text-ink-faint">Photos: {s.imageCredit}</p>}
            </section>
          )}
        </div>
      </article>

      {related.length > 0 && (
        <section aria-labelledby="related-news" className="mx-auto mt-10 max-w-5xl">
          <div className="mb-3 flex items-end justify-between">
            <h2 id="related-news" className="font-display text-2xl font-extrabold tracking-wide uppercase">
              More news
            </h2>
            <Link href="/news" className="text-sm font-bold text-brand-fg hover:underline">
              All news
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {related.map((r) => (
              <NewsTile key={r.id} item={r} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
