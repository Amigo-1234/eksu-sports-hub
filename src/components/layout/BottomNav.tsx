"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { NewsDot } from "@/components/news/NewsDot";
import { BOTTOM_NAV, isActivePath } from "./navigation";
import { useShellStatus } from "./shell-status";

/** Thumb-reachable primary navigation for phones and tablets: a floating glass bar. Hidden from lg up. */
export function BottomNav() {
  const { live: liveCount, news: latestNews } = useShellStatus();
  const pathname = usePathname();
  const typing = useTyping();
  const current = BOTTOM_NAV.findIndex(({ href, alsoActive = [] }) => [href, ...alsoActive].some((h) => isActivePath(pathname, h)));

  return (
    <nav
      aria-label="Primary"
      hidden={typing}
      className="pointer-events-none fixed inset-x-0 bottom-[var(--bottom-nav-gap)] z-40 px-3 lg:hidden"
    >
      <ul className="pointer-events-auto relative mx-auto grid h-[var(--bottom-nav-h)] max-w-md grid-cols-5 rounded-full glass p-1">
        {/* The lens behind the current tab: slides across when the tab changes. */}
        <li
          aria-hidden="true"
          className={`glass-lens pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/5)] rounded-full transition-[transform,opacity] duration-300 ease-out ${current < 0 ? "opacity-0" : ""}`}
          style={{ transform: `translateX(${Math.max(0, current) * 100}%)` }}
        />
        {BOTTOM_NAV.map(({ href, label, icon: Icon }, i) => {
          const active = i === current;
          const showLive = href === "/matches" && liveCount > 0;
          return (
            <li key={href} className="relative flex min-w-0">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition-[color,transform] active:scale-95 ${
                  active ? "text-brand-fg" : "text-ink"
                }`}
              >
                <span className="relative">
                  <Icon size={22} {...(href === "/favourites" ? { filled: active } : {})} />
                  {href === "/news" && <NewsDot latest={latestNews} className="-top-0.5 -right-1" />}
                  {showLive && (
                    <span className="absolute -top-1 -right-2.5 grid h-4 min-w-4 place-items-center rounded-full bg-live px-1 text-[10px] leading-none font-bold text-canvas tabular-nums">
                      {liveCount}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate">
                  {label}
                  {showLive && <span className="sr-only">, {liveCount} in progress</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const TEXT_ENTRY = 'textarea, select, [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="range"]):not([type="file"])';

/**
 * True while a text field has focus. Phones show the on-screen keyboard then,
 * and iOS would pin this fixed bar mid-screen above it, so we hide it.
 */
function useTyping() {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const check = () => {
      const el = document.activeElement;
      setTyping(!!el && el instanceof HTMLElement && el.matches(TEXT_ENTRY));
    };
    // focusout fires before the next element is focused: check on the next tick.
    const later = () => setTimeout(check, 0);
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", later);
    return () => {
      document.removeEventListener("focusin", check);
      document.removeEventListener("focusout", later);
    };
  }, []);
  return typing;
}
