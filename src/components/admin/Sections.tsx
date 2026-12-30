"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { tabCls, tabRowCls } from "./Tabs";

export interface Section {
  id: string;
  label: string;
  /** Small note beside the label: a count, or what is missing. */
  note?: string;
  attention?: boolean;
  content: ReactNode;
}

/**
 * One record, split into named sections. Everything is already on the page, so
 * switching is instant and unsaved text in another section is kept. A link to
 * any id inside a section (#result, #events, #operators …) opens that section.
 */
export function Sections({ sections, initial, label }: { sections: Section[]; initial?: string; label: string }) {
  const [active, setActive] = useState(initial && sections.some((s) => s.id === initial) ? initial : sections[0].id);
  const root = useRef<HTMLDivElement>(null);

  const openHash = useCallback((hash: string) => {
    const id = decodeURIComponent(hash.replace(/^#/, ""));
    const target = id ? document.getElementById(id) : null;
    const panel = target?.closest<HTMLElement>("[data-panel]");
    if (!target || !panel || !root.current?.contains(panel)) return;
    setActive(panel.dataset.panel!);
    requestAnimationFrame(() => {
      for (let d = target.closest("details"); d; d = d.parentElement?.closest("details") ?? null) d.open = true;
      if (target !== panel) target.scrollIntoView({ block: "start" });
    });
  }, []);

  useEffect(() => {
    const first = requestAnimationFrame(() => openHash(location.hash));
    const onHash = () => openHash(location.hash);
    // Links on this same page: the router changes the address without a hashchange event.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.("a[href*='#']") as HTMLAnchorElement | null;
      if (a && a.pathname === location.pathname) requestAnimationFrame(() => openHash(a.hash));
    };
    window.addEventListener("hashchange", onHash);
    document.addEventListener("click", onClick);
    return () => {
      cancelAnimationFrame(first);
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("click", onClick);
    };
  }, [openHash]);

  const choose = (id: string) => {
    setActive(id);
    history.replaceState(history.state, "", `#section-${id}`);
  };

  return (
    <div ref={root}>
      <div
        role="tablist"
        aria-label={label}
        className={tabRowCls}
        onKeyDown={(e) => {
          const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
          if (!step) return;
          e.preventDefault();
          const next = sections[(sections.findIndex((s) => s.id === active) + step + sections.length) % sections.length];
          choose(next.id);
          document.getElementById(`tab-${next.id}`)?.focus();
        }}
      >
        {sections.map((s) => (
          <button key={s.id} id={`tab-${s.id}`} type="button" role="tab" aria-selected={s.id === active} aria-controls={`section-${s.id}`} tabIndex={s.id === active ? 0 : -1} onClick={() => choose(s.id)} className={tabCls(s.id === active)}>
            {s.label}
            {s.note && <span className={`text-xs tabular-nums ${s.attention ? "font-semibold text-loss" : "text-ink-faint"}`}>{s.note}</span>}
          </button>
        ))}
      </div>
      {sections.map((s) => (
        <div key={s.id} id={`section-${s.id}`} data-panel={s.id} role="tabpanel" aria-labelledby={`tab-${s.id}`} hidden={s.id !== active} className="scroll-mt-20 space-y-4">
          {s.content}
        </div>
      ))}
    </div>
  );
}
