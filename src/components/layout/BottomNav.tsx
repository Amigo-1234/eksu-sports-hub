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

  return (
    <nav
      aria-label="Primary"
      hidden={typing}
      className="pointer-events-none fixed inset-x-0 bottom-[var(--bottom-nav-gap)] z-40 px-3 lg:hidden"
    >
      <ul className="pointer-events-auto mx-auto grid h-[var(--bottom-nav-h)] max-w-md grid-cols-5 gap-0.5 rounded-full border border-line-strong/60 bg-chrome/80 p-1 shadow-[0_8px_28px_rgb(0_0_0/0.22)] backdrop-blur-xl backdrop-saturate-150">
        {BOTTOM_NAV.map(({ href, label, icon: Icon, alsoActive = [] }) => {
          const active = [href, ...alsoActive].some((h) => isActivePath(pathname, h));
          const showLive = href === "/matches" && liveCount > 0;
          return (
            <li key={href} className="flex min-w-0">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition-[background-color,color,transform] active:scale-95 ${
                  active ? "bg-ink/8 text-brand-fg" : "text-ink-muted hover:text-ink"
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
