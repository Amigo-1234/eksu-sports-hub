"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { inputCls } from "./ui";

export interface Choice {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]+/g, " ");
const SHOW = 60;

/**
 * A select you can type into, for long lists (teams, players). Submits the
 * chosen value under `name`; typed text that is not on the list is refused by
 * the browser before the form is sent.
 */
export function SearchSelect({
  name,
  options,
  value,
  defaultValue = "",
  onChange,
  required,
  disabled,
  placeholder = "Type to search",
  id,
  "aria-describedby": describedBy,
}: {
  name: string;
  options: Choice[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  id?: string;
  "aria-describedby"?: string;
}) {
  const [own, setOwn] = useState(defaultValue);
  const chosen = value ?? own;
  const label = options.find((o) => o.value === chosen)?.label ?? "";
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();

  const hits = useMemo(() => {
    const terms = norm(typed ?? "").split(/\s+/).filter(Boolean);
    return options.filter((o) => terms.every((t) => norm(`${o.label} ${o.hint ?? ""}`).includes(t)));
  }, [options, typed]);
  const shown = hits.slice(0, SHOW);

  const pick = (v: string) => {
    if (value === undefined) setOwn(v);
    onChange?.(v);
    setTyped(null);
    setOpen(false);
  };

  // Text that matches nothing must not pass as a choice.
  useEffect(() => {
    input.current?.setCustomValidity(typed && !chosen ? "Choose from the list." : "");
  }, [typed, chosen]);
  // form.reset() (after "save and add another") clears it like any field.
  useEffect(() => {
    const form = input.current?.form;
    if (!form || value !== undefined) return;
    const reset = () => {
      setOwn(defaultValue);
      setTyped(null);
    };
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [defaultValue, value]);

  const move = (step: number) => {
    if (!open) return setOpen(true);
    const next = Math.max(0, Math.min(shown.length - 1, at + step));
    setAt(next);
    requestAnimationFrame(() => list.current?.children[next]?.scrollIntoView({ block: "nearest" }));
  };

  return (
    <div className="relative">
      <input type="hidden" name={name} value={chosen} disabled={disabled} />
      <input
        ref={input}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && shown[at] ? `${listId}-${at}` : undefined}
        aria-describedby={describedBy}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        value={typed ?? label}
        onChange={(e) => {
          setTyped(e.target.value);
          setAt(0);
          setOpen(true);
          if (chosen) {
            if (value === undefined) setOwn("");
            onChange?.("");
          }
        }}
        onFocus={(e) => e.target.select()}
        onClick={() => {
          setOpen(true);
          setAt(0);
        }}
        onBlur={() => {
          setOpen(false);
          // Exactly one match left: take it, as a plain select would.
          if (typed && hits.length === 1 && !hits[0].disabled) pick(hits[0].value);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            move(e.key === "ArrowDown" ? 1 : -1);
          } else if (e.key === "Enter" && open) {
            e.preventDefault();
            if (shown[at] && !shown[at].disabled) pick(shown[at].value);
          } else if (e.key === "Escape" && open) {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          }
        }}
        className={`${inputCls} pr-8`}
      />
      <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-faint">
        <path d="M6 9l6 6 6-6" />
      </svg>
      {open && !disabled && (
        <ul ref={list} id={listId} role="listbox" className="absolute top-full right-0 left-0 z-40 mt-1 max-h-64 overflow-y-auto rounded-lg border border-line-strong bg-surface p-1 shadow-[0_8px_24px_-6px_rgb(16_24_40/0.18)]">
          {shown.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={o.value === chosen}
              aria-disabled={o.disabled || undefined}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => !o.disabled && pick(o.value)}
              onMouseMove={() => i !== at && setAt(i)}
              className={`flex min-h-11 items-center justify-between gap-3 rounded-md px-2.5 py-1 text-sm lg:min-h-8 ${o.disabled ? "text-ink-faint" : "cursor-pointer"} ${i === at ? "bg-brand-50" : ""} ${o.value === chosen ? "font-semibold" : ""}`}
            >
              <span className="min-w-0 break-words">{o.label}</span>
              {o.hint && <span className="shrink-0 text-xs text-ink-muted">{o.hint}</span>}
            </li>
          ))}
          {hits.length === 0 && <li className="px-2.5 py-2 text-sm text-ink-muted">Nothing matches “{typed}”.</li>}
          {hits.length > SHOW && <li className="px-2.5 py-1.5 text-xs text-ink-muted">{hits.length - SHOW} more. Keep typing.</li>}
        </ul>
      )}
    </div>
  );
}
