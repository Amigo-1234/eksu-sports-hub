"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NewsDot } from "@/components/news/NewsDot";
import { NAV_ITEMS, isActivePath } from "./navigation";
import { useShellStatus } from "./shell-status";

/**
 * Header category nav (lg+): text tabs with an underline for the current
 * section. Badges sit on top of the label, so they never move the other tabs.
 */
export function DesktopNav() {
  const pathname = usePathname();
  const { live, news } = useShellStatus();
  return (
    <nav aria-label="Primary" className="hidden h-full min-w-0 lg:block">
      <ul className="flex h-full items-stretch">
        {NAV_ITEMS.filter((i) => i.inHeader !== false).map(({ href, label }) => {
          const active = isActivePath(pathname, href);
          return (
            <li key={href} className="flex">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative flex items-center px-2.5 text-[15px] font-semibold whitespace-nowrap transition-colors xl:px-3.5 ${
                  active ? "text-ink" : "text-ink-muted hover:text-ink"
                }`}
              >
                <span className="relative">
                  {label}
                  {href === "/news" && <NewsDot latest={news} className="-top-0.5 -right-2.5" />}
                  {href === "/live" && live > 0 && (
                    <span className="absolute -top-2.5 -right-3 grid h-4 min-w-4 place-items-center rounded-full bg-live px-1 text-[10px] leading-none font-bold text-canvas tabular-nums">
                      {live}
                      <span className="sr-only"> matches in progress</span>
                    </span>
                  )}
                </span>
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-2 bottom-0 h-[3px] rounded-t-full transition-colors ${active ? "bg-brand-600" : "bg-transparent"}`}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
