import Image from "next/image";
import type { ReactNode } from "react";
import { IntentLink } from "@/components/ui/IntentLink";
import { formatLongDate, formatShortDate } from "@/lib/format";
import { NEWS_CATEGORIES, type NewsItem } from "@/lib/news/feed";

/*
 * Editorial cards. Every card reads the same way: photo, category (and the
 * competition or team), headline, summary, date. Headlines are never set on
 * photos, so they stay readable on any picture.
 *
 * Stories published on EKSU Sports Hub open their page here; external
 * (Amigo World) items open that exact article in a new tab.
 */

const isLocal = (i: NewsItem) => i.url.startsWith("/");

/** "Match report · Unity Cup": one small line of text above a headline. */
export function Kicker({ category, kind, context, className = "" }: { category: NewsItem["category"]; kind?: NewsItem["kind"]; context?: string | null; className?: string }) {
  return (
    <span className={`block truncate text-[11px] leading-tight font-bold tracking-[0.05em] uppercase ${className}`}>
      <span className="text-brand-fg">{NEWS_CATEGORIES[category]}</span>
      {kind === "opinion" && <span className="text-ink"> · Opinion</span>}
      {context && <span className="text-ink-muted"> · {context}</span>}
    </span>
  );
}

function Photo({ item, sizes, priority }: { item: NewsItem; sizes: string; priority?: boolean }) {
  if (!item.imageUrl)
    return (
      <span className="absolute inset-0 grid place-items-center bg-brand-800" aria-hidden="true">
        <Image src="/brand/eksu-crest-192.png" alt="" width={56} height={56} className="opacity-60" />
      </span>
    );
  // Match photos are mostly of people: crop from below, so faces stay in the frame.
  const fit = "object-cover object-[50%_25%]";
  if (isLocal(item)) return <Image src={item.imageUrl} alt={item.imageAlt} fill priority={priority} sizes={sizes} className={fit} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- external, pre-sized images from Amigo World
    <img src={item.imageUrl} alt={item.imageAlt} loading={priority ? "eager" : "lazy"} decoding="async" className={`absolute inset-0 size-full ${fit}`} />
  );
}

function StoryLink({ item, className, children }: { item: NewsItem; className: string; children: ReactNode }) {
  return isLocal(item) ? (
    <IntentLink href={item.url} className={className}>
      {children}
    </IntentLink>
  ) : (
    <a href={item.url} target="_blank" rel="noopener" className={className}>
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

const focus = "focus-visible:outline-2 focus-visible:outline-brand-600";

/** Lead story: large photo, headline and summary below it. */
export function NewsLead({ item, as: Heading = "h2", priority = true }: { item: NewsItem; as?: "h2" | "h3"; /** Load the photo first: only where it is at the top of the page. */ priority?: boolean }) {
  return (
    <article className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <StoryLink item={item} className={`group block ${focus} focus-visible:-outline-offset-2`}>
        <span className="relative block aspect-[16/10] bg-subtle sm:aspect-[16/9]">
          <Photo item={item} sizes="(min-width: 1024px) 46rem, 100vw" priority={priority} />
        </span>
        <span className="block p-4 sm:p-5">
          <Kicker category={item.category} kind={item.kind} context={item.context} />
          <Heading className="mt-2 font-display text-[27px] leading-[1.06] font-extrabold text-balance group-hover:text-brand-fg sm:text-[36px]">{item.headline}</Heading>
          {item.summary && <span className="mt-2 line-clamp-3 text-[15px] leading-relaxed text-ink-muted">{item.summary}</span>}
          <time dateTime={item.publishedAt} className="mt-3 block text-xs text-ink-muted">
            {formatLongDate(item.publishedAt)}
          </time>
        </span>
      </StoryLink>
    </article>
  );
}

/** Compact row: headline with a small photo. */
export function NewsRow({ item, as: Heading = "h3" }: { item: NewsItem; as?: "h2" | "h3" }) {
  return (
    <article>
      <StoryLink item={item} className={`group flex gap-3 py-3 ${focus}`}>
        <span className="relative aspect-[4/3] w-28 shrink-0 self-start overflow-hidden rounded-lg bg-subtle sm:w-32">
          <Photo item={item} sizes="8rem" />
        </span>
        <span className="min-w-0 flex-1">
          <Kicker category={item.category} kind={item.kind} context={item.context} />
          <Heading className="mt-1 line-clamp-3 font-display text-[18px] leading-[1.14] font-bold group-hover:text-brand-fg">{item.headline}</Heading>
          <time dateTime={item.publishedAt} className="mt-1.5 block text-xs text-ink-muted">
            {formatShortDate(item.publishedAt)}
          </time>
        </span>
      </StoryLink>
    </article>
  );
}

/** Grid card. On phones it lies down as a row, so a page of stories stays quick to scan. */
export function NewsTile({ item, as: Heading = "h3" }: { item: NewsItem; as?: "h2" | "h3" }) {
  return (
    <article className="h-full overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <StoryLink item={item} className={`group flex h-full gap-3 p-2.5 sm:flex-col sm:gap-0 sm:p-0 ${focus} focus-visible:-outline-offset-2`}>
        <span className="relative aspect-square w-26 shrink-0 self-start overflow-hidden rounded-lg bg-subtle sm:aspect-[16/10] sm:w-full sm:rounded-none">
          <Photo item={item} sizes="(min-width: 1024px) 23rem, (min-width: 640px) 50vw, 6.5rem" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col sm:p-3.5">
          <Kicker category={item.category} kind={item.kind} context={item.context} />
          <Heading className="mt-1 line-clamp-3 font-display text-[18px] leading-[1.14] font-bold group-hover:text-brand-fg sm:mt-1.5 sm:text-[20px]">{item.headline}</Heading>
          {item.summary && <span className="mt-1.5 line-clamp-2 text-sm leading-snug text-ink-muted max-sm:hidden">{item.summary}</span>}
          <time dateTime={item.publishedAt} className="mt-auto pt-1.5 text-xs text-ink-muted sm:pt-3">
            {formatShortDate(item.publishedAt)}
          </time>
        </span>
      </StoryLink>
    </article>
  );
}
