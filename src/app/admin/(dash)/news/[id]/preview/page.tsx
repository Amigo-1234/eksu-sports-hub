import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StoryBody } from "@/components/news/StoryBody";
import { getNewsPost } from "@/lib/admin/data/news";
import { formatLongDate } from "@/lib/format";
import { NEWS_CATEGORIES } from "@/lib/news/feed";
import { newsImageUrl } from "@/lib/news/media";

export const metadata: Metadata = { title: "Preview story", robots: { index: false } };

/** How the saved story will look to readers (drafts included). Admin only (dashboard layout). */
export default async function PreviewNewsPage({ params }: PageProps<"/admin/news/[id]/preview">) {
  const { id } = await params;
  const post = await getNewsPost(id);
  if (!post) notFound();
  const paragraphs = post.body.replace(/\r\n/g, "\n").split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
  const [lead, ...gallery] = post.images;
  return (
    <div className="site-colours mx-auto max-w-2xl">
      <p className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-sm font-semibold text-warn">
        Preview of the last saved version{post.status === "DRAFT" ? " — this draft is not public." : "."}
        <Link href={`/admin/news/${post.id}`} className="underline">Back to editing</Link>
      </p>
      <article className="rounded-card border border-line bg-surface p-4 sm:p-6">
        <p className="text-xs font-extrabold tracking-wide text-brand-fg uppercase">
          {NEWS_CATEGORIES[post.category as keyof typeof NEWS_CATEGORIES] ?? post.category}
          {post.kind === "opinion" ? " · Opinion" : ""}
        </p>
        <h1 className="mt-1 font-display text-3xl leading-tight font-extrabold">{post.title}</h1>
        {post.summary && <p className="mt-2 text-lg text-ink-muted">{post.summary}</p>}
        <p className="mt-2 text-xs text-ink-faint">{post.published_at ? formatLongDate(post.published_at) : "Not published yet"}</p>
        {lead && (
          <figure className="mt-4">
            <Image src={newsImageUrl(lead.path)} alt={lead.alt} width={lead.width} height={lead.height} sizes="(max-width: 700px) 100vw, 672px" className="h-auto w-full rounded-lg" />
            <figcaption className="mt-1 text-xs text-ink-muted">{lead.caption ?? lead.alt}</figcaption>
          </figure>
        )}
        {paragraphs.length > 0 ? <StoryBody paragraphs={paragraphs} /> : <p className="mt-5 text-ink-faint">No story text yet.</p>}
        {gallery.length > 0 && (
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {gallery.map((g) => (
              <li key={g.path}>
                <figure>
                  <Image src={newsImageUrl(g.path)} alt={g.alt} width={g.width} height={g.height} sizes="(max-width: 700px) 50vw, 220px" className="aspect-[4/3] w-full rounded-md object-cover" />
                  <figcaption className="mt-1 line-clamp-2 text-[11px] text-ink-faint">{g.caption ?? g.alt}</figcaption>
                </figure>
              </li>
            ))}
          </ul>
        )}
      </article>
    </div>
  );
}
