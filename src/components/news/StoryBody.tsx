import Link from "next/link";
import { linkMentions } from "@/lib/players";

/**
 * Article text, in full. A paragraph starting with "## " is a section heading.
 * The first mention of each player with a public profile links to it.
 */
export function StoryBody({ paragraphs, mentions = [] }: { paragraphs: string[]; mentions?: { name: string; href: string }[] }) {
  const used = new Set<string>();
  return (
    <div id="story-text" className="mt-6 space-y-5 text-[17px] leading-[1.7] text-ink sm:text-[18px]">
      {paragraphs.map((p, i) =>
        /^##\s+\S/.test(p) ? (
          <h2 key={i} className="pt-3 font-display text-[23px] leading-tight font-bold">
            {p.replace(/^##\s+/, "")}
          </h2>
        ) : (
          <p key={i}>
            {linkMentions(p, mentions, used).map((part, j) =>
              typeof part === "string" ? (
                part
              ) : (
                <Link key={j} href={part.href} prefetch={false} className="font-semibold text-brand-fg underline decoration-brand-fg/30 underline-offset-2 hover:decoration-brand-fg">
                  {part.text}
                </Link>
              ),
            )}
          </p>
        ),
      )}
    </div>
  );
}
