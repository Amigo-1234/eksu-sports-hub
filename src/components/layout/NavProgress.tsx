"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** A slim bar under the header while the next page is on its way, so a tap always gets an answer. */
export function NavProgress() {
  const here = `${usePathname()}?${useSearchParams()}`;
  /** The address we were on when a link was tapped; stale (and hidden) as soon as the address changes. */
  const [from, setFrom] = useState<string | null>(null);

  useEffect(() => {
    let slow: ReturnType<typeof setTimeout> | undefined;
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href || a.target || a.hasAttribute("download") || a.origin !== location.origin) return;
      if (a.pathname === location.pathname && a.search === location.search) return;
      clearTimeout(slow);
      clearTimeout(giveUp);
      slow = setTimeout(() => setFrom(here), 120); // quick pages never flash it
      giveUp = setTimeout(() => setFrom(null), 12_000);
    };
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("click", onClick);
      clearTimeout(slow);
      clearTimeout(giveUp);
    };
  }, [here]);

  if (from !== here) return null;
  return (
    <div role="progressbar" aria-label="Loading page" className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+var(--header-stripe,0px))] z-50 h-0.5 overflow-hidden bg-brand-600/20">
      <div className="h-full w-1/3 animate-nav-progress bg-brand-600 motion-reduce:w-full motion-reduce:animate-none" />
    </div>
  );
}
