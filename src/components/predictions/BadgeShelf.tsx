import type { Badge } from "@/lib/fan/league";

/** Earned badges in colour, locked ones greyed with what it takes (and progress). */
export function BadgeShelf({ badges }: { badges: Badge[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {badges.map((b) => (
        <li
          key={b.id}
          className={`flex items-center gap-2.5 rounded-card border px-3 py-2.5 ${b.earned ? "border-accent-400/60 bg-accent-400/10" : "border-dashed border-line-strong bg-surface"}`}
        >
          <span
            className={`grid size-10 shrink-0 place-items-center rounded-full text-xl ${b.earned ? "bg-accent-400/25" : "bg-subtle opacity-50 grayscale"}`}
            aria-hidden="true"
          >
            {b.emoji}
          </span>
          <span className="min-w-0">
            <span
              className={`block text-sm leading-tight font-extrabold ${b.earned ? "" : "text-ink-muted"}`}
            >
              {b.name}
            </span>
            <span className="block text-[11px] leading-tight text-ink-faint">
              {b.earned ? "Earned" : b.how}
              {!b.earned && b.progress ? ` · ${b.progress}` : ""}
            </span>
          </span>
          <span className="sr-only">{b.earned ? "earned" : "locked"}</span>
        </li>
      ))}
    </ul>
  );
}
