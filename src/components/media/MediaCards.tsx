import Image from "next/image";
import Link from "next/link";
import { TeamCrest } from "@/components/team/TeamCrest";
import { IntentLink } from "@/components/ui/IntentLink";
import { categoryLabel } from "@/lib/media/core";
import { formatDuration } from "@/lib/media/mp4";
import type { MediaCard, MediaPhoto } from "@/lib/media/public";
import { PLATFORM_PUBLISHER } from "@/lib/media/publisher";
import { teamPath } from "@/lib/seo";
import type { Team } from "@/lib/types";
import { ShareButton } from "./ShareButton";
import { FileVideo, VideoPlayer } from "./VideoPlayer";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
const photoCount = (n: number) => `${n} photo${n === 1 ? "" : "s"}`;

/**
 * Who published it. EKSU Sports Hub's own posts carry its logo and link to its
 * publisher page; a team's posts carry the team. `platform` comes from the
 * post itself, so a missing team is never mistaken for the platform.
 */
export function MediaByline({ platform, team, name: fallback, children }: { platform: boolean; team: Team | null; name?: string; children: React.ReactNode }) {
  const name = platform ? PLATFORM_PUBLISHER.name : (team?.name ?? fallback ?? "Team media");
  const href = platform ? PLATFORM_PUBLISHER.path : team ? teamPath(team) : null;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid size-11 shrink-0 place-items-center">
        {platform ? <Image src={PLATFORM_PUBLISHER.logo} alt="" width={40} height={40} /> : team ? <TeamCrest team={team} size="md" className="scale-125" /> : null}
      </span>
      <div className="min-w-0 leading-tight">
        {href ? (
          <Link href={href} prefetch={false} className="block truncate text-[15px] font-bold hover:underline">
            {name}
          </Link>
        ) : (
          <span className="block truncate text-[15px] font-bold">{name}</span>
        )}
        <span className="mt-0.5 block truncate text-[13px] text-ink-muted">
          {platform && `${PLATFORM_PUBLISHER.type} · `}
          {children}
        </span>
      </div>
    </div>
  );
}

/** Photos of a post: one in its own proportions, or a tidy group of up to four. Opens the full gallery. */
function Mosaic({ photos, href, title, priority }: { photos: MediaPhoto[]; href: string; title: string; priority: boolean }) {
  const shown = photos.slice(0, photos.length === 2 ? 2 : photos.length === 3 ? 3 : 4);
  const extra = photos.length - shown.length;
  const label = `Open ${photoCount(photos.length)}: ${title}`;
  const first = photos[0];
  if (!first) return null;
  const big = <Image src={first.src} alt={first.alt} fill priority={priority} sizes="(min-width: 768px) 40rem, 100vw" className="object-cover" />;
  if (photos.length === 1) {
    // Very tall photos are shown to 4:5, as in any feed; the whole photo is one tap away.
    const r = Math.min(1.91, Math.max(0.8, first.width / first.height));
    return (
      <IntentLink href={href} aria-label={label} className="relative block w-full bg-subtle" style={{ aspectRatio: r }}>
        {big}
      </IntentLink>
    );
  }
  return (
    <IntentLink href={href} aria-label={label} className={`grid aspect-[4/3] gap-0.5 bg-surface ${shown.length === 2 ? "grid-cols-2" : `grid-cols-[2fr_1fr] ${shown.length === 3 ? "grid-rows-2" : "grid-rows-3"}`}`}>
      {shown.map((p, i) => (
        <span key={p.src} className={`relative overflow-hidden bg-subtle ${i === 0 && shown.length > 2 ? (shown.length === 3 ? "row-span-2" : "row-span-3") : ""}`}>
          {i === 0 && shown.length > 2 ? (
            big
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- ready-made 640 px copy from the storage CDN
            <img src={p.thumb} alt={p.alt} loading={priority ? "eager" : "lazy"} decoding="async" className="absolute inset-0 size-full object-cover" />
          )}
          {extra > 0 && i === shown.length - 1 && (
            <span className="absolute inset-0 grid place-items-center bg-black/55 font-display text-2xl font-bold text-white" aria-hidden="true">
              +{extra}
            </span>
          )}
        </span>
      ))}
    </IntentLink>
  );
}

/** "Just now", "3h", "2d", then the date: the way feeds date their posts. */
export function postAge(iso: string, now = Date.now()): string {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h`;
  if (minutes < 7 * 24 * 60) return `${Math.floor(minutes / 1440)}d`;
  return DATE.format(new Date(iso));
}

/**
 * One post in the Media Centre feed, in the order people know from social
 * apps: who, the picture edge to edge, share, then the caption and its links.
 */
export function MediaPost({
  item,
  team,
  tagged = [],
  match,
  priority = false,
  pinned = false,
}: {
  item: MediaCard;
  team: Team | null;
  tagged?: Team[];
  match: string | null;
  priority?: boolean;
  pinned?: boolean;
}) {
  const href = `/media/${item.slug}`;
  const platform = item.publisher === "PLATFORM";
  const link = "inline-flex min-h-8 items-center font-semibold text-brand-fg hover:underline";
  return (
    <article aria-labelledby={`m-${item.id}`} className="-mx-3 border-y border-line bg-surface sm:mx-0 sm:overflow-hidden sm:rounded-card sm:border sm:shadow-card">
      <div className="px-3 py-2.5">
        <MediaByline platform={platform} team={team} name={item.team?.name}>
          <time dateTime={item.publishedAt} title={DATE.format(new Date(item.publishedAt))} suppressHydrationWarning>
            {postAge(item.publishedAt)}
          </time>
          {pinned ? " · Pinned" : !platform && ` · ${categoryLabel(item.category)}`}
        </MediaByline>
      </div>
      {item.kind === "VIDEO" ? <PostVideo item={item} priority={priority} preview fit="feed" className="" /> : <Mosaic photos={item.photos} href={href} title={item.title} priority={priority} />}
      <div className="flex items-center justify-between px-1.5 pt-1">
        <ShareButton path={href} title={item.title} className="inline-flex h-11 items-center gap-2 rounded-full px-2.5 text-sm font-bold hover:bg-subtle" />
        <IntentLink href={href} className="inline-flex h-11 items-center rounded-full px-2.5 text-sm font-bold text-brand-fg hover:bg-subtle">
          {item.kind === "VIDEO" ? "Watch video" : `View ${photoCount(item.photos.length)}`}
        </IntentLink>
      </div>
      <div className="px-4 pb-4 text-[15px] leading-snug">
        <h2 id={`m-${item.id}`} className="text-[16px] font-bold">
          <IntentLink href={href} className="hover:underline">
            {item.title}
          </IntentLink>
        </h2>
        {item.description && <p className="mt-1 line-clamp-3 whitespace-pre-line text-ink">{item.description}</p>}
        {(match || item.competition || tagged.length > 0) && (
          <p className="mt-1 flex flex-wrap gap-x-3 text-sm">
            {item.competition && (
              <span className="text-ink-muted">
                Competition:{" "}
                <IntentLink href={`/competitions/${item.competition.id}`} className={link}>
                  {item.competition.name}
                </IntentLink>
              </span>
            )}
            {match && item.matchId && (
              <IntentLink href={`/matches/${item.matchId}`} className={link}>
                {match}
              </IntentLink>
            )}
            {tagged.slice(0, 4).map((t) => (
              <IntentLink key={t.id} href={teamPath(t)} className={link}>
                {t.shortName}
              </IntentLink>
            ))}
          </p>
        )}
        {item.credit && (
          <p className="mt-1 text-xs text-ink-muted">
            {item.kind === "VIDEO" ? "Video" : "Photos"}: {item.credit}
          </p>
        )}
      </div>
    </article>
  );
}

/** The post's video, wherever it is hosted. */
export function PostVideo({ item, fit, ...rest }: { item: MediaCard; priority?: boolean; preview?: boolean; fit?: "feed" | "full"; className?: string }) {
  if (item.video) return <FileVideo video={item.video} poster={item.photos[0] ?? null} title={item.title} priority={rest.priority} fit={fit} className={rest.className} />;
  if (item.videoId) return <VideoPlayer provider={item.videoProvider} videoId={item.videoId} title={item.title} {...rest} />;
  return null;
}

/** Grid tile for one published item (team, match, player and competition pages). */
export function MediaTile({ item }: { item: MediaCard }) {
  return (
    <article className="h-full overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <IntentLink href={`/media/${item.slug}`} className="group block h-full focus-visible:-outline-offset-2">
        <span className="relative block aspect-video overflow-hidden bg-subtle">
          {item.cover && (
            // eslint-disable-next-line @next/next/no-img-element -- served from the storage / video CDN, already sized
            <img src={item.cover} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" decoding="async" />
          )}
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-bold text-white">
            {item.kind === "VIDEO" ? (
              <>
                <svg viewBox="0 0 24 24" className="size-3 fill-white" aria-hidden="true">
                  <path d="M8 5v14l11-7z" />
                </svg>
                {item.video?.duration ? formatDuration(item.video.duration) : "Video"}
              </>
            ) : (
              photoCount(item.photos.length)
            )}
          </span>
        </span>
        <span className="block p-3">
          <span className="block truncate text-[11px] font-bold tracking-[0.05em] text-brand-fg uppercase">
            {categoryLabel(item.category)}
            <span className="text-ink-muted"> · {item.publisher === "PLATFORM" ? PLATFORM_PUBLISHER.name : (item.team?.shortName ?? item.team?.name)}</span>
          </span>
          <h3 className="mt-1 line-clamp-2 font-display text-[18px] leading-[1.14] font-bold group-hover:text-brand-fg">{item.title}</h3>
          <time dateTime={item.publishedAt} className="mt-1.5 block text-xs text-ink-muted">
            {DATE.format(new Date(item.publishedAt))}
          </time>
        </span>
      </IntentLink>
    </article>
  );
}

export function MediaGrid({ items }: { items: MediaCard[] }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
      {items.map((m) => (
        <MediaTile key={m.id} item={m} />
      ))}
    </div>
  );
}
