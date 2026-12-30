"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { NavIcon } from "./NavIcon";
import type { NavIconName } from "./nav";

export interface MenuItem {
  href: string;
  label: string;
  hint?: string;
  icon?: NavIconName;
  external?: boolean;
}

/** A button that opens a short list of links. Arrow keys move, Escape closes, focus returns to the button. */
export function Menu({ label, trigger, triggerClass, items, header, footer, align = "right", hotkey }: { label?: string; trigger: ReactNode; triggerClass: string; items: MenuItem[]; header?: ReactNode; footer?: ReactNode; align?: "left" | "right"; hotkey?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const targets = () => [...(box.current?.querySelectorAll<HTMLElement>("[data-menu] a, [data-menu] button") ?? [])];

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  useEffect(() => {
    if (!hotkey) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== hotkey || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      setOpen(true);
      requestAnimationFrame(() => box.current?.querySelector<HTMLElement>("[data-menu] a")?.focus());
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [hotkey]);

  return (
    <div
      ref={box}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
          button.current?.focus();
        }
        if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
        e.preventDefault();
        if (!open) setOpen(true);
        requestAnimationFrame(() => {
          const all = targets();
          const at = all.indexOf(document.activeElement as HTMLElement);
          all[(at + (e.key === "ArrowDown" ? 1 : at < 0 ? 0 : -1) + all.length) % all.length]?.focus();
        });
      }}
      onBlur={(e) => {
        if (open && e.relatedTarget && !box.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button ref={button} type="button" aria-expanded={open} aria-controls={id} aria-label={label} onClick={() => setOpen((o) => !o)} className={triggerClass}>
        {trigger}
      </button>
      <div id={id} data-menu hidden={!open} className={`absolute top-full z-40 mt-1.5 w-72 max-w-[calc(100vw-1.5rem)] rounded-lg border border-line-strong bg-surface p-1 text-ink shadow-[0_8px_24px_-6px_rgb(16_24_40/0.18)] ${align === "right" ? "right-0" : "left-0"}`}>
        {header}
        <ul>
          {items.map((i) => (
            <li key={i.href}>
              <Link href={i.href} target={i.external ? "_blank" : undefined} onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13.5px] font-medium hover:bg-subtle focus-visible:bg-subtle lg:min-h-9">
                {i.icon && <NavIcon name={i.icon} size={16} className="text-ink-faint" />}
                <span className="min-w-0">
                  {i.label}
                  {i.hint && <span className="block text-xs font-normal text-ink-muted">{i.hint}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {footer}
      </div>
    </div>
  );
}

/** Shortcuts must never fire while someone is writing. */
export function isTyping(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
}
