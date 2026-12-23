import Link from "next/link";
import { categoryLabel } from "@/lib/media/core";
import type { MediaCard } from "@/lib/media/public";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });

function Badge({ item }: { item: MediaCard }) {
  return (
    <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white uppercase">
      {item.kind === "VIDEO" ? (
        <>
          <svg viewBox="0 0 24 24" className="size-3 fill-white" aria-hidden="true">
            <path d="M8 5v14l11-7z" />
          </svg>
          Video
        </>
      ) : (
        `${item.photos.length} photo${item.photos.length === 1 ? "" : "s"}`
      )}
    </span>
  );
}

/** Grid tile for one published item (photo set or video). */
export function MediaTile({ item, priority = false }: { item: MediaCard; priority?: boolean }) {
  return (
    <article className="group overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <Link href={`/media/${item.slug}`} className="block">
        <div className="relative aspect-video overflow-hidden bg-subtle">
          {item.cover && (
            // eslint-disable-next-line @next/next/no-img-element -- served from the storage / video CDN, already sized
            <img src={item.cover} alt="" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" loading={priority ? "eager" : "lazy"} decoding="async" />
          )}
          <Badge item={item} />
        </div>
        <div className="space-y-1 p-3">
          <p className="text-[11px] font-bold tracking-wide text-brand-fg uppercase">
            {categoryLabel(item.category)}
            {item.team ? ` · ${item.team.shortName || item.team.name}` : ""}
          </p>
          <h3 className="line-clamp-2 leading-snug font-bold group-hover:underline">{item.title}</h3>
          <p className="text-xs text-ink-muted">
            <time dateTime={item.publishedAt}>{DATE.format(new Date(item.publishedAt))}</time>
          </p>
        </div>
      </Link>
    </article>
  );
}

export function MediaGrid({ items, priorityCount = 0 }: { items: MediaCard[]; priorityCount?: number }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((m, i) => (
        <MediaTile key={m.id} item={m} priority={i < priorityCount} />
      ))}
    </div>
  );
}

/** Large lead card for the featured item. */
export function MediaHero({ item }: { item: MediaCard }) {
  return (
    <article className="group overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <Link href={`/media/${item.slug}`} className="grid sm:grid-cols-[3fr_2fr]">
        <div className="relative aspect-video bg-subtle">
          {item.cover && (
            // eslint-disable-next-line @next/next/no-img-element -- storage / video CDN image
            <img src={item.kind === "VIDEO" ? item.cover : (item.photos[0]?.src ?? item.cover)} alt="" className="size-full object-cover" loading="eager" fetchPriority="high" decoding="async" />
          )}
          <Badge item={item} />
        </div>
        <div className="flex flex-col justify-center gap-2 p-4">
          <p className="text-xs font-bold tracking-wide text-brand-fg uppercase">Featured · {categoryLabel(item.category)}</p>
          <h2 className="font-display text-2xl leading-tight font-extrabold uppercase group-hover:underline sm:text-3xl">{item.title}</h2>
          {item.description && <p className="line-clamp-3 text-sm text-ink-muted">{item.description}</p>}
          <p className="text-xs text-ink-muted">
            {item.team ? `${item.team.name} · ` : ""}
            <time dateTime={item.publishedAt}>{DATE.format(new Date(item.publishedAt))}</time>
          </p>
        </div>
      </Link>
    </article>
  );
}
