import Link from "next/link";
import { ChevronRightIcon, TrophyIcon } from "@/components/ui/icons";
import { formatDuration } from "@/lib/operator/clock";
import { brandFor } from "@/lib/competition-brands";
import type { Competition } from "@/lib/types";

export function competitionMeta(c: Competition): string {
  const format = brandFor(c.id)?.formatPending ? "Format TBC" : c.hasGroups ? "Group stage" : c.format === "league" ? "League" : "Knockout";
  const category = c.category === "women" ? "Women" : c.category === "men" ? "Men" : "Mixed";
  const length = c.halfSeconds ? ` · 2 × ${formatDuration(c.halfSeconds)}` : "";
  return `${format} · ${category} · ${c.season}${length}`;
}

export function CompetitionBadge({ competition, size = 36 }: { competition: Competition; size?: number }) {
  const brand = brandFor(competition.id);
  if (brand) {
    return (
      <span
        className="grid shrink-0 place-items-center rounded-md"
        style={{ width: size, height: size, background: brand.theme.from, color: brand.theme.accent, boxShadow: `inset 0 0 0 1.5px ${brand.theme.accent}` }}
        aria-hidden="true"
      >
        <TrophyIcon size={Math.round(size * 0.52)} />
      </span>
    );
  }
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-md ${
        competition.format === "league" ? "bg-brand-50 text-brand-fg" : "bg-accent-100 text-accent-700"
      }`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <TrophyIcon size={Math.round(size * 0.52)} />
    </span>
  );
}

export function CompetitionLinkList({ competitions }: { competitions: Competition[] }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
      {competitions.map((c) => (
        <li key={c.id}>
          <Link
            href={`/competitions/${c.id}`}
            className="flex min-h-12 items-center gap-3 px-3 py-2 transition-colors hover:bg-subtle"
          >
            <CompetitionBadge competition={c} size={30} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{c.name}</span>
              <span className="block truncate text-xs text-ink-faint">{competitionMeta(c)}</span>
            </span>
            <ChevronRightIcon size={16} className="shrink-0 text-ink-faint" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
