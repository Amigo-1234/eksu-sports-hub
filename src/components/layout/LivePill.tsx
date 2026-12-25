"use client";

import Link from "next/link";
import { useShellStatus } from "./shell-status";

/** "2 Live" shortcut in the phone header. First in its right-aligned group, so nothing moves when it appears. */
export function LivePill() {
  const { live } = useShellStatus();
  if (live === 0) return null;
  return (
    <Link
      href="/live"
      aria-label={`${live} live ${live === 1 ? "match" : "matches"}`}
      className="mr-0.5 flex h-8 items-center gap-1.5 rounded-full border border-live/40 bg-live-soft px-2.5 text-xs font-bold tracking-wide whitespace-nowrap text-live uppercase hover:bg-live/15 max-[359px]:hidden lg:hidden"
    >
      <span className="relative flex size-2" aria-hidden="true">
        <span className="absolute inset-0 rounded-full bg-live motion-safe:animate-live-pulse" />
        <span className="relative size-2 rounded-full bg-live" />
      </span>
      {live}
      <span className="max-[399px]:hidden">Live</span>
    </Link>
  );
}
