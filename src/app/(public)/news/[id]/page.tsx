import type { Metadata } from "next";
import { AdSlot } from "@/components/ads/AdSlot";
import Image from "next/image";
import { notFound } from "next/navigation";
import crest from "../../../../../public/brand/eksu-crest-192.png";
import { FanZone } from "@/components/fan/FanZone";
import { NewsShare } from "@/components/news/NewsShare";
import { StoryBody } from "@/components/news/StoryBody";
import { StoryLinks } from "@/components/news/StoryLinks";
import { Kicker, NewsTile } from "@/components/news/NewsTiles";
import { Gallery } from "@/components/media/Gallery";
import { BackLink } from "@/components/ui/BackLink";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { DownloadIcon } from "@/components/ui/icons";
import { formatLongDate } from "@/lib/format";
import { allStories, findStory } from "@/lib/news/dashboard";
import { contextLabel, storyContexts } from "@/lib/news/context";
import { storyItem } from "@/lib/news/source";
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

/*
 * Articles are the same for everyone, so the finished page is kept and served
 * straight away, rebuilt in the background at most every 5 minutes (and at once
 * after an editor's change, through the cache tags). Likes and comments load in
 * the browser. An unknown address is built on first request.
 */
export const dynamic = "force-static";
export const revalidate = 300;
export function generateStaticParams() {
  return [];
}

/** Saves the original photo (same-origin file, so the browser downloads it). */
function DownloadPhoto({ src, slug }: { src: string; slug: string }) {
  return (
    <a
      href={src}
      download={`eksu-sports-hub-${slug}-${src.split("/").pop()}`}
      className="inline-flex shrink-0 items-center gap-1 font-semibold text-ink-muted hover:text-ink hover:underline"
    >
      <DownloadIcon size={14} />
      Download<span className="sr-only"> photo</span>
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

  const url = `${SITE_URL}/news/${s.id}`;
  const minutes = Math.max(1, Math.round(s.body.join(" ").split(/\s+/).length / 200));
  const others = (await allStories()).filter((r) => r.id !== s.id);
  const contexts = await storyContexts([s, ...others]);
  const about = contexts.get(s.id);
  // Related: the same match first, then the same competition or teams, then the newest.
  const closeness = (r: (typeof others)[number]) => {
    const c = contexts.get(r.id);
    if (s.matchId && r.matchId === s.matchId) return 3;
    const sameTeam = c?.teams.some((t) => about?.teams.some((x) => x.id === t.id)) ? 1 : 0;
    return sameTeam + (about?.competition && c?.competition?.id === about.competition.id ? 1 : 0);
  };
  const related = others
    .map((r) => ({ r, score: closeness(r) }))
    .sort((a, b) => b.score - a.score) // stable: newest first within each group
    .slice(0, 3)
    .map(({ r }) => storyItem(r, contexts.get(r.id)));
  const mentions = mentionedPlayers(await getPlayerLinks(), [s.headline, s.summary, ...s.body].join(" "));

  return (
    <div>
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
      <article aria-labelledby="story-title" className="mx-auto max-w-[44rem]">
        <BackLink fallbackHref="/news" label="News" />
        <header>
          <Kicker category={s.category} kind={s.kind} context={contextLabel(about)} className="text-[12px]" />
          <h1 id="story-title" className="mt-2 font-display text-[32px] leading-[1.05] font-extrabold text-balance sm:text-[46px]">
            {s.headline}
          </h1>
          {s.summary && <p className="mt-3 text-[17px] leading-relaxed text-ink-muted sm:text-[19px]">{s.summary}</p>}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-y border-line py-3">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-full border border-line bg-surface">
                <Image src={crest} alt="" width={24} height={24} />
              </span>
              <span className="text-sm leading-tight">
                <span className="block font-bold">{s.author ?? "EKSU Sports Hub"}</span>
                <span className="text-ink-muted">
                  <time dateTime={s.publishedAt}>
                    {formatLongDate(s.publishedAt)}, {timeOf(s.publishedAt)}
                  </time>{" "}
                  · {minutes} min read
                </span>
              </span>
            </div>
            <NewsShare url={url} title={s.headline} />
          </div>
        </header>

        {img && (
          <figure className="mt-5">
            {/* The whole photo, never cropped. Its box is sized before it loads, so the text below never moves. */}
            <div className="-mx-3 bg-subtle sm:mx-0 sm:overflow-hidden sm:rounded-card">
              <Image
                src={img.src}
                alt={img.alt}
                width={img.width}
                height={img.height}
                priority
                sizes="(min-width: 768px) 44rem, 100vw"
                className="mx-auto block h-auto"
                style={{ width: `min(100%, calc(80svh * ${(img.width / img.height).toFixed(4)}))`, aspectRatio: `${img.width} / ${img.height}` }}
              />
            </div>
            <figcaption className="mt-2 flex items-start justify-between gap-4 text-[13px] leading-snug text-ink-muted">
              <span>
                {img.caption ?? img.alt}
                {s.imageCredit && <span> Photo: {s.imageCredit}</span>}
              </span>
              <DownloadPhoto src={img.src} slug={s.id} />
            </figcaption>
          </figure>
        )}

        <StoryBody paragraphs={s.body} mentions={mentions} />

        {s.gallery.length > 0 && (
          <section aria-labelledby="story-photos" className="mt-8">
            <SectionHeader id="story-photos" title="Photos" />
            <Gallery photos={s.gallery} title={s.headline} downloadAs={`eksu-sports-hub-${s.id}`} />
            {s.imageCredit && <p className="mt-2 text-[13px] text-ink-muted">Photos: {s.imageCredit}</p>}
          </section>
        )}

        <StoryLinks matchId={s.matchId} context={about} players={mentions} />
        <AdSlot />
        <div className="mt-6 border-t border-line pt-5">
          <FanZone kind="news" id={s.id} />
        </div>
      </article>

      {related.length > 0 && (
        <section aria-labelledby="related-news" className="mt-10 border-t border-line pt-6">
          <SectionHeader id="related-news" title="More news" href="/news" linkLabel="All news" />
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
