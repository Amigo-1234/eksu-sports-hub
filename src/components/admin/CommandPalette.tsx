"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { SearchGroup } from "@/lib/admin/search";
import { isTyping } from "./Menu";
import { findPages, type NavIconName } from "./nav";
import { NavIcon } from "./NavIcon";

interface Row {
  key: string;
  href: string;
  label: string;
  detail?: string;
  icon: NavIconName;
}

const MIN = 2;
const never = () => () => {};
const onMac = () => /Mac/.test(navigator.userAgent);

/**
 * Search everything and jump anywhere (Ctrl or Cmd + K). Pages are matched in
 * the browser; records come from /admin/api/search, which checks the ADMIN role
 * on every request. One request at a time, 220 ms after typing stops.
 */
export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; groups: SearchGroup[]; error?: string } | null>(null);
  const [at, setAt] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const mac = useSyncExternalStore(never, onMac, () => false);
  const term = q.trim();
  const show = useCallback(() => {
    setQ("");
    setFound(null);
    setAt(0);
    setOpen(true);
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k";
      const slash = e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping(e.target) && !document.querySelector("dialog[open]");
      if (!k && !slash) return;
      e.preventDefault();
      if (dialog.current?.open) setOpen(false);
      else if (!document.querySelector("dialog[open]")) show();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [show]);

  useEffect(() => {
    if (!open || term.length < MIN) return;
    const stop = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/admin/api/search?q=${encodeURIComponent(term)}`, { signal: stop.signal, headers: { accept: "application/json" } });
        // Signed out: the login page answers instead of JSON.
        if (res.redirected || res.status === 403) return setFound({ q: term, groups: [], error: "Your session has ended. Sign in again." });
        if (!res.ok) throw new Error();
        setFound({ q: term, groups: ((await res.json()) as { groups: SearchGroup[] }).groups });
      } catch (e) {
        if ((e as Error).name !== "AbortError") setFound({ q: term, groups: [], error: "Search is not available right now. Pages below still work." });
      }
    }, 220);
    return () => {
      clearTimeout(t);
      stop.abort();
    };
  }, [open, term]);

  const pages = findPages(term);
  const records = term.length >= MIN && found ? found.groups : [];
  const waiting = term.length >= MIN && found?.q !== term;
  const sections: { title: string; rows: Row[] }[] = [
    ...records.map((g) => ({ title: g.title, rows: g.items.map((i) => ({ key: `${g.title}${i.href}`, href: i.href, label: i.label, detail: i.detail, icon: g.icon })) })),
    ...(term
      ? [{ title: "Pages and actions", rows: pages.map((p) => ({ key: p.href + p.label, href: p.href, label: p.label, icon: p.icon })) }]
      : [
          { title: "Create", rows: pages.filter((p) => p.kind === "create").map((p) => ({ key: p.href + p.label, href: p.href, label: p.label, icon: "plus" as const })) },
          { title: "Go to", rows: pages.filter((p) => p.kind === "page").map((p) => ({ key: p.href, href: p.href, label: p.label, icon: p.icon })) },
        ]),
  ].filter((s) => s.rows.length);
  const rows = sections.flatMap((s) => s.rows);
  const current = Math.min(at, Math.max(0, rows.length - 1));
  const go = (r: Row | undefined) => {
    if (!r) return;
    // A form with unsaved text may refuse (ActionForm guard).
    if (!window.dispatchEvent(new Event("admin-leave", { cancelable: true }))) return;
    setOpen(false);
    router.push(r.href);
  };
  const move = (step: number) => {
    if (!rows.length) return;
    const next = (current + step + rows.length) % rows.length;
    setAt(next);
    requestAnimationFrame(() => list.current?.querySelector(`#cmd-${next}`)?.scrollIntoView({ block: "nearest" }));
  };

  return (
    <>
      <button type="button" onClick={show} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" className="flex size-11 items-center justify-center gap-2 rounded-lg text-[13.5px] text-ink-muted hover:border-ink-faint md:h-9 md:w-64 md:justify-start md:border md:border-line-strong md:bg-surface md:px-2.5 xl:w-80">
        <NavIcon name="search" size={16} />
        <span className="sr-only md:not-sr-only">Search or jump to…</span>
        <kbd className="ml-auto hidden rounded border border-line px-1.5 font-sans text-[11px] text-ink-faint md:inline">{mac ? "⌘ K" : "Ctrl K"}</kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label="Search the admin"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialog.current) setOpen(false);
        }}
        className="mx-auto mt-[8vh] mb-auto w-[min(40rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-line-strong bg-surface p-0 text-ink shadow-[0_20px_60px_-12px_rgb(10_26_51/0.4)] backdrop:bg-brand-900/40"
      >
        {open && (
          <>
            <div className="flex items-center gap-2.5 border-b border-line px-4">
              <NavIcon name="search" className="text-ink-faint" />
              <input
                autoFocus
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setAt(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    move(1);
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    move(-1);
                  } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    go(rows[current]);
                  }
                }}
                role="combobox"
                aria-expanded="true"
                aria-controls="cmd-list"
                aria-activedescendant={rows.length ? `cmd-${current}` : undefined}
                aria-label="Search players, teams, fixtures, competitions, news, media and pages"
                placeholder="Player, team, fixture, story or page"
                maxLength={60}
                autoComplete="off"
                spellCheck={false}
                className="h-13 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-faint"
              />
              <button type="button" onClick={() => setOpen(false)} className="rounded border border-line px-1.5 text-[11px] text-ink-faint hover:text-ink">
                Esc
              </button>
            </div>
            <div ref={list} id="cmd-list" role="listbox" aria-label="Results" className="max-h-[min(26rem,60dvh)] overflow-y-auto p-1.5">
              {found?.error && found.q === term && (
                <p role="alert" className="px-2.5 py-2 text-[13px] font-semibold text-loss">
                  {found.error}
                </p>
              )}
              {sections.map((s) => (
                <div key={s.title} role="group" aria-label={s.title} className="pb-1">
                  <p className="px-2.5 pt-2 pb-1 text-[12px] font-semibold text-ink-faint" aria-hidden="true">
                    {s.title}
                  </p>
                  {s.rows.map((r) => {
                    const i = rows.indexOf(r);
                    return (
                      <div
                        key={r.key}
                        id={`cmd-${i}`}
                        role="option"
                        aria-selected={i === current}
                        onMouseMove={() => i !== current && setAt(i)}
                        onClick={() => go(r)}
                        className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2.5 py-1.5 text-sm lg:min-h-9 ${i === current ? "bg-brand-50" : ""}`}
                      >
                        <NavIcon name={r.icon} size={16} className={i === current ? "text-brand-fg" : "text-ink-faint"} />
                        <span className="min-w-0 flex-1 truncate font-medium">{r.label}</span>
                        {r.detail && <span className="max-w-[45%] shrink-0 truncate text-[12.5px] text-ink-muted">{r.detail}</span>}
                      </div>
                    );
                  })}
                </div>
              ))}
              {rows.length === 0 && !waiting && <p className="px-3 py-8 text-center text-sm text-ink-muted">Nothing found for “{term}”. Try a surname or a team&rsquo;s short name.</p>}
            </div>
            <p role="status" className="flex h-9 items-center justify-between border-t border-line px-4 text-[12px] text-ink-muted">
              <span>{waiting ? "Searching…" : term.length === 1 ? "Type one more letter to search records" : `${rows.length} result${rows.length === 1 ? "" : "s"}`}</span>
              <span className="hidden sm:inline" aria-hidden="true">
                ↑ ↓ to move, Enter to open
              </span>
            </p>
          </>
        )}
      </dialog>
    </>
  );
}
