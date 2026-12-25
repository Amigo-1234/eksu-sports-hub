import Link from "next/link";

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });
const DM = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", timeZone: "UTC" });

/**
 * Horizontal matchday picker (Africa/Lagos dates that have matches). The
 * selected day is a ?date= link, so it works without JavaScript and can be shared.
 */
export function DateStrip({
  base,
  days,
  selected,
  today,
  extra = "",
}: {
  base: string;
  days: string[];
  selected: string | null;
  today: string;
  /** Other query parameters to keep, e.g. "competition=…". */
  extra?: string;
}) {
  const href = (d: string | null) => {
    const q = [extra, d ? `date=${d}` : ""].filter(Boolean).join("&");
    return q ? `${base}?${q}` : base;
  };
  if (days.length < 2) return null;
  return (
    <nav aria-label="Matchdays" className="max-w-full overflow-x-auto [scrollbar-width:none]">
      <ul className="flex gap-1.5 pb-1">
        <li>
          <Link
            href={href(null)}
            aria-current={selected === null ? "page" : undefined}
            className={`flex h-14 min-w-14 flex-col items-center justify-center rounded-xl border px-2 text-xs font-extrabold ${selected === null ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-surface"}`}
          >
            ALL
          </Link>
        </li>
        {days.map((d) => {
          const date = new Date(`${d}T12:00:00Z`);
          const on = d === selected;
          return (
            <li key={d}>
              <Link
                href={href(d)}
                aria-current={on ? "page" : undefined}
                className={`flex h-14 min-w-14 flex-col items-center justify-center rounded-xl border px-2 ${on ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-surface"}`}
              >
                <span className={`text-[10px] font-bold uppercase ${on ? "text-white/80" : d === today ? "text-live" : "text-ink-muted"}`}>{d === today ? "Today" : DAY.format(date)}</span>
                <span className="text-sm font-extrabold tabular-nums">{DM.format(date)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
