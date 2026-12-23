import { SectionHeader } from "@/components/ui/SectionHeader";
import { listMedia, type MediaFilter } from "@/lib/media/public";
import { MediaGrid } from "./MediaCards";

/**
 * "Photos & videos" block for team, match, player and competition pages. The
 * same published item appears everywhere it is linked; nothing is duplicated.
 * Renders nothing when there is no media.
 */
export async function MediaSection({ filter, id = "media", title = "Photos & videos", limit = 3, moreHref }: { filter: MediaFilter; id?: string; title?: string; limit?: number; moreHref?: string }) {
  const { items, hasMore } = await listMedia(filter, 1, limit);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={id}>
      <SectionHeader id={id} title={title} href={hasMore || moreHref ? (moreHref ?? "/media") : undefined} linkLabel="More media" />
      <MediaGrid items={items} />
    </section>
  );
}
