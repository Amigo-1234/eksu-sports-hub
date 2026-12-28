"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const OLD_MS = 120_000;

/**
 * For pages kept ready-made and rebuilt in the background: the first visitor
 * after a quiet spell gets the previous copy, whose visit has just started a
 * rebuild. This swaps the new copy in a moment later, and again when someone
 * returns to a tab left open. Live scores never wait for it.
 */
export function FreshPage({ renderedAt }: { renderedAt: number }) {
  const router = useRouter();
  // Judged once, on arrival. A new copy must not be judged again: on a phone with a
  // wrong clock every copy looks old, and the page would refresh for ever.
  const [firstCopy] = useState(renderedAt);
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const renew = () => {
      timers.splice(0).forEach(clearTimeout);
      // The first request can come before the rebuild is done; the second collects it.
      for (const ms of [2_500, 9_000]) timers.push(setTimeout(() => router.refresh(), ms));
    };
    if (Date.now() - firstCopy > OLD_MS) renew();
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > OLD_MS) renew();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      timers.forEach(clearTimeout);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [firstCopy, router]);
  return null;
}
