"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import crest from "../../../public/brand/eksu-crest-192.png";
import { activeHref, NAV } from "./nav";
import { NAV_COOKIE, type NavState } from "./nav-state";
import { NavIcon } from "./NavIcon";

const save = (s: NavState) => {
  document.cookie = `${NAV_COOKIE}=${s.mini ? "mini" : "full"}|${s.closed.join(",")}; path=/admin; max-age=31536000; samesite=lax`;
};

function Links({ mini, closed, onToggleGroup, onNavigate, onTip }: { mini: boolean; closed: string[]; onToggleGroup: (key: string) => void; onNavigate?: () => void; onTip?: (tip: { label: string; top: number } | null) => void }) {
  const active = activeHref(usePathname());
  return (
    <nav aria-label="Admin" className={mini ? "space-y-2" : "space-y-3"}>
      {NAV.map((group) => {
        const here = group.items.some((i) => i.href === active);
        const open = mini || !group.heading || here || !closed.includes(group.key);
        const listId = `nav-${group.key}`;
        return (
          <div key={group.key} className={mini && group.heading ? "border-t border-white/10 pt-2" : ""}>
            {group.heading && !mini && (
              <button
                type="button"
                onClick={() => onToggleGroup(group.key)}
                aria-expanded={open}
                aria-controls={listId}
                disabled={here}
                className="flex h-8 w-full items-center justify-between rounded-md px-2.5 text-left text-[12px] font-semibold text-white/60 enabled:hover:text-white lg:h-6"
              >
                {group.heading}
                {!here && <NavIcon name="chevron" size={12} className={`transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`} />}
              </button>
            )}
            <ul id={listId} hidden={!open} className="space-y-px">
              {group.items.map((item) => {
                const on = item.href === active;
                const tip = (e: { currentTarget: HTMLElement }) => mini && onTip?.({ label: item.label, top: e.currentTarget.getBoundingClientRect().top });
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      onMouseEnter={tip}
                      onFocus={tip}
                      onMouseLeave={() => onTip?.(null)}
                      onBlur={() => onTip?.(null)}
                      aria-current={on ? "page" : undefined}
                      aria-label={mini ? item.label : undefined}
                      className={`relative flex h-11 items-center gap-2.5 rounded-md text-[13.5px] font-medium transition-colors focus-visible:outline-accent-400! lg:h-8 ${mini ? "justify-center" : "px-2.5"} ${
                        on ? "bg-white/12 text-white before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-accent-400" : "text-white/75 hover:bg-white/7 hover:text-white"
                      }`}
                    >
                      <NavIcon name={item.icon} size={mini ? 18 : 16} />
                      {!mini && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function Identity({ mini }: { mini: boolean }) {
  return (
    <Link href="/admin" className={`flex h-14 shrink-0 items-center gap-2.5 border-b border-white/10 focus-visible:outline-accent-400! ${mini ? "justify-center" : "px-4"}`} aria-label="Admin dashboard">
      <span className="grid size-8 shrink-0 place-items-center rounded-md bg-white p-0.5">
        <Image src={crest} alt="" width={26} height={26} />
      </span>
      {!mini && (
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[14px] font-bold text-white">EKSU Sports Hub</span>
          <span className="block text-[11.5px] text-white/60">Operations workspace</span>
        </span>
      )}
    </Link>
  );
}

const toggled = (s: NavState, key: string): NavState => ({ ...s, closed: s.closed.includes(key) ? s.closed.filter((k) => k !== key) : [...s.closed, key] });

/** Desktop menu: folds to icons, remembers how it was left. */
export function Sidebar({ initial, account }: { initial: NavState; account: React.ReactNode }) {
  const [state, setState] = useState(initial);
  const [tip, setTip] = useState<{ label: string; top: number } | null>(null);
  const change = (next: NavState) => {
    setState(next);
    setTip(null);
    save(next);
  };
  const { mini } = state;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "b") {
        // Ctrl+B is "bold" while writing.
        if ((e.target as HTMLElement).closest?.("textarea,[contenteditable]")) return;
        e.preventDefault();
        setState((s) => {
          const next = { ...s, mini: !s.mini };
          save(next);
          return next;
        });
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col bg-brand-900 text-white lg:flex ${mini ? "w-15" : "w-58"}`}>
      <Identity mini={mini} />
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3 [scrollbar-color:rgb(255_255_255/0.25)_transparent] [scrollbar-width:thin]" onScroll={() => setTip(null)}>
        <Links mini={mini} closed={state.closed} onToggleGroup={(k) => change(toggled(state, k))} onTip={setTip} />
      </div>
      <div className="border-t border-white/10 p-2">
        <button
          type="button"
          onClick={() => change({ ...state, mini: !mini })}
          aria-pressed={mini}
          aria-label={mini ? "Expand menu" : "Shrink menu to icons"}
          title={`${mini ? "Expand" : "Shrink"} menu (Ctrl or ⌘ + B)`}
          className={`flex h-8 w-full items-center gap-2.5 rounded-md text-[13px] text-white/60 hover:bg-white/7 hover:text-white focus-visible:outline-accent-400! ${mini ? "justify-center" : "px-2.5"}`}
        >
          <NavIcon name="panel" size={16} />
          {!mini && "Shrink menu"}
        </button>
        {!mini && account}
      </div>
      {mini && tip && (
        <span role="tooltip" style={{ top: tip.top }} className="pointer-events-none fixed left-16 z-50 flex h-8 items-center rounded-md bg-ink px-2.5 text-[13px] font-medium text-white">
          {tip.label}
        </span>
      )}
    </aside>
  );
}

/** Phone and small tablet menu (native <dialog>: focus trap, Escape, inert page). */
export function MobileNav({ account }: { account: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [closed, setClosed] = useState<string[]>([]);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-subtle lg:hidden">
        <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
        <span className="sr-only">Open menu</span>
      </button>
      <dialog
        ref={ref}
        aria-label="Admin menu"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === ref.current) setOpen(false);
        }}
        className="m-0 h-dvh max-h-dvh w-[min(19rem,85vw)] max-w-none bg-brand-900 p-0 text-white backdrop:bg-ink/50"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-white/10 pr-1.5 [&>a]:border-0">
            <Identity mini={false} />
            <button type="button" onClick={() => setOpen(false)} className="grid size-11 place-items-center rounded-lg hover:bg-white/10">
              <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
              <span className="sr-only">Close menu</span>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2.5">
            {open && <Links mini={false} closed={closed} onToggleGroup={(k) => setClosed((c) => toggled({ mini: false, closed: c }, k).closed)} onNavigate={() => setOpen(false)} />}
          </div>
          <div className="border-t border-white/10 p-3">{account}</div>
        </div>
      </dialog>
    </>
  );
}
