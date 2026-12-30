import Link from "next/link";
import type { Tab } from "./nav";

const base = "flex h-11 shrink-0 items-center gap-1.5 border-b-2 px-2.5 xl:px-3 text-[13.5px] font-medium whitespace-nowrap transition-colors lg:h-9";
export const tabCls = (on: boolean) => `${base} ${on ? "border-brand-700 font-semibold text-ink" : "border-transparent text-ink-muted hover:border-line-strong hover:text-ink"}`;
export const tabRowCls = "-mx-4 mb-4 flex overflow-x-auto border-b border-line px-1 [scrollbar-width:none] sm:mx-0 sm:px-0";

/** Links between pages of one workspace, or between saved views of one list. */
export function Tabs({ items, current, label }: { items: (Tab & { count?: number })[]; current: string; label: string }) {
  return (
    <nav aria-label={label} className={tabRowCls}>
      {items.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.href === current ? "page" : undefined} className={tabCls(t.href === current)}>
          {t.label}
          {t.count !== undefined && <span className="text-xs text-ink-faint tabular-nums">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
