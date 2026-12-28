"use client";

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";

/* Written by hand: Node and browsers can format dates differently, which breaks hydration. */
const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Scrolls the strip so the chosen day is in the middle, before the first paint. */
const CENTRE = `(function(){var n=document.currentScript.parentElement,a=n.querySelector("[data-centre]");if(a)n.scrollLeft=a.offsetLeft-(n.clientWidth-a.offsetWidth)/2})()`;

/**
 * Horizontal day picker (Africa/Lagos dates). The selected day is a ?date=
 * link, so it works without JavaScript and can be shared.
 */
export function DateStrip({
  base,
  days,
  selected,
  today,
  extra = "",
  all = true,
  busy,
  away = false,
}: {
  base: string;
  days: string[];
  selected: string | null;
  today: string;
  /** Other query parameters to keep, e.g. "competition=…". */
  extra?: string;
  /** Offer "All" (no day chosen). Without it, the plain address means today. */
  all?: boolean;
  /** Days with matches, marked with a dot. Leave out when every day shown has some. */
  busy?: string[];
  /** The strip leads to another page, which should open at its top. */
  away?: boolean;
}) {
  const nav = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const n = nav.current;
    const a = n?.querySelector<HTMLElement>("[data-centre]");
    if (n && a) n.scrollLeft = a.offsetLeft - (n.clientWidth - a.offsetWidth) / 2;
  }, [selected]);

  const href = (d: string | null) => {
    const q = [extra, d && (all || d !== today) ? `date=${d}` : ""].filter(Boolean).join("&");
    return q ? `${base}?${q}` : base;
  };
  if (all && days.length < 2) return null;

  const tab = (key: string, link: string, on: boolean, top: string, bottom: string, label: string | undefined, isToday: boolean, dot: boolean) => (
    <li key={key} className="shrink-0">
      <Link
        href={link}
        scroll={away}
        // Day links are filters of one list: search engines follow the plain pages instead.
        rel={key === "all" ? undefined : "nofollow"}
        aria-current={on ? (away ? "date" : "page") : undefined}
        aria-label={label}
        data-centre={on ? "" : undefined}
        className={`relative flex h-14 min-w-[4.25rem] flex-col items-center justify-center px-2 transition-colors ${
          on || isToday ? "text-brand-fg" : "text-ink-muted hover:text-ink"
        }`}
      >
        <span className="text-[11px] leading-4 font-semibold tracking-wide">{top}</span>
        <span className={`text-[15px] leading-5 tabular-nums ${on ? "font-extrabold" : "font-semibold"}`}>{bottom}</span>
        {dot && <span aria-hidden="true" className={`absolute top-1.5 right-2.5 size-1.5 rounded-full ${on ? "bg-brand-600" : "bg-accent-500"}`} />}
        <span aria-hidden="true" className={`absolute inset-x-2 bottom-0 h-[3px] rounded-t-full ${on ? "bg-brand-600" : "bg-transparent"}`} />
      </Link>
    </li>
  );

  return (
    <nav ref={nav} aria-label="Match days" suppressHydrationWarning className="scrollbar-none relative -mx-3 max-w-[100vw] overflow-x-auto border-b border-line sm:mx-0 sm:max-w-full">
      <ul className="flex w-max min-w-full px-1 sm:px-0">
        {all && tab("all", href(null), selected === null, "ALL", "Days", "All days", false, false)}
        {days.map((d) => {
          const date = new Date(`${d}T12:00:00Z`);
          const isToday = d === today;
          const dm = `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
          const has = busy?.includes(d) ?? false;
          return tab(d, href(d), d === selected, isToday ? "TODAY" : WEEKDAYS[date.getUTCDay()], dm, `${isToday ? "Today, " : ""}${LONG[date.getUTCDay()]} ${dm}${has ? ", has matches" : ""}`, isToday, has);
        })}
      </ul>
      <script dangerouslySetInnerHTML={{ __html: CENTRE }} />
    </nav>
  );
}
