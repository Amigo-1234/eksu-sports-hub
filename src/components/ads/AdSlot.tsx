"use client";

import { useEffect, useRef } from "react";
import { ADSENSE_CLIENT, ADSENSE_SLOT } from "@/lib/ads";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * One responsive Google ad, clearly labelled. Renders nothing until AdSense is
 * configured; hides itself if Google has no ad to show. Never placed inside live
 * scores, line-ups or the countdown.
 */
export function AdSlot({ className = "" }: { className?: string }) {
  const pushed = useRef(false);
  useEffect(() => {
    if (!ADSENSE_CLIENT || !ADSENSE_SLOT || pushed.current) return;
    pushed.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      /* blocked by an ad blocker: nothing to show */
    }
  }, []);
  if (!ADSENSE_CLIENT || !ADSENSE_SLOT) return null;
  return (
    <aside aria-label="Advertisement" className={`my-6 [&:has(ins[data-ad-status=unfilled])]:hidden ${className}`}>
      <p className="mb-1 text-center text-[10px] font-semibold tracking-[0.18em] text-ink-faint uppercase">Advertisement</p>
      <ins
        className="adsbygoogle block min-h-[90px] overflow-hidden rounded-card bg-subtle"
        data-ad-client={ADSENSE_CLIENT}
        data-ad-slot={ADSENSE_SLOT}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
