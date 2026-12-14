import Image from "next/image";
import Link from "next/link";
import { STORIES } from "@/lib/news/stories";

const DRAW_STORY = "vc-cup-2026-2027-official-group-stage-draw";

/** Faculty features published for the VC Cup, newest first, as a swipeable photo rail. */
export function VcCupStories() {
  const stories = STORIES.filter((s) => s.published && s.id.includes("vc-cup-2026-2027") && s.id !== DRAW_STORY && s.image)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, 8);
  if (stories.length === 0) return null;
  return (
    <section aria-labelledby="vc-stories" className="space-y-3">
      <div className="px-1">
        <p className="text-[11px] font-bold tracking-[0.22em] text-accent-700 uppercase">Road to the crown</p>
        <h2 id="vc-stories" className="font-display text-2xl leading-tight font-extrabold uppercase">Faculty stories</h2>
      </div>
      <ul className="-mx-3 flex snap-x snap-mandatory scroll-px-3 gap-3 overflow-x-auto px-3 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
        {stories.map((s) => (
          <li key={s.id} className="w-[72%] shrink-0 snap-start sm:w-auto">
            <Link href={`/news/${s.id}`} className="group relative block aspect-[4/5] overflow-hidden sm:aspect-[4/3] rounded-[18px] bg-[#081429] shadow-[0_10px_30px_-14px_rgba(3,10,30,.7)]">
              <Image
                src={s.image!.src}
                alt={s.image!.alt}
                fill
                sizes="(min-width: 640px) 30vw, 72vw"
                className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#04070f] via-[#04070f]/30 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-3.5 text-white">
                <span className="inline-block rounded-full bg-[#f1c55a] px-2 py-0.5 text-[10px] font-extrabold tracking-[0.14em] text-[#081429] uppercase">VC Cup</span>
                <p className="mt-1.5 line-clamp-3 font-display text-[17px] leading-[1.1] font-extrabold">{s.headline}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
