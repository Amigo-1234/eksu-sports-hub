import { BallIcon, CrownIcon, FlameIcon, StarIcon, TargetIcon, TrendUpIcon, TrophyIcon } from "@/components/ui/icons";
import type { Badge, BadgeIconKey } from "@/lib/fan/league";

const ICON: Record<BadgeIconKey, (p: { size?: number }) => React.ReactNode> = {
  target: (p) => <TargetIcon {...p} />,
  star: (p) => <StarIcon {...p} />,
  ball: (p) => <BallIcon {...p} />,
  flame: (p) => <FlameIcon {...p} />,
  trophy: (p) => <TrophyIcon {...p} />,
  trend: (p) => <TrendUpIcon {...p} />,
  crown: (p) => <CrownIcon {...p} />,
};

/** Earned badges in colour, locked ones greyed with what it takes (and progress). */
export function BadgeShelf({ badges }: { badges: Badge[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {badges.map((b) => (
        <li
          key={b.id}
          className={`flex items-center gap-2.5 rounded-card border px-3 py-2.5 ${b.earned ? "border-line bg-surface" : "border-dashed border-line-strong bg-surface"}`}
        >
          <span
            className={`grid size-10 shrink-0 place-items-center rounded-full ${b.earned ? "bg-brand-700 text-white" : "bg-subtle text-ink-faint"}`}
            aria-hidden="true"
          >
            {ICON[b.icon]({ size: 18 })}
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
