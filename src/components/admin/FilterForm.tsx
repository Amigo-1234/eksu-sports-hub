"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type ReactNode } from "react";

/**
 * Filter bar for a list. Choices apply at once, typing applies after a pause,
 * and everything lives in the address (so Back, reload and bookmarks work).
 * `values` is what the server used: fields follow it when a filter is cleared.
 */
export function FilterForm({ action, values, keep = {}, children, label }: { action: string; values: Record<string, string | undefined>; keep?: Record<string, string | undefined>; children: ReactNode; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const signature = JSON.stringify(values);

  useEffect(() => {
    const now = JSON.parse(signature) as Record<string, string>;
    for (const el of form.current?.elements ?? []) {
      const field = el as HTMLInputElement;
      if (field.name && field !== document.activeElement && field.value !== (now[field.name] ?? "")) field.value = now[field.name] ?? "";
    }
  }, [signature]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const apply = () => {
    clearTimeout(timer.current);
    if (!form.current) return;
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(keep)) if (v) q.set(k, v);
    for (const [k, v] of new FormData(form.current)) if (typeof v === "string" && v.trim()) q.set(k, v.trim());
    const s = q.toString();
    start(() => router.replace(s ? `${action}?${s}` : action, { scroll: false }));
  };

  return (
    <form
      ref={form}
      role="search"
      aria-label={label}
      aria-busy={pending}
      action={action}
      className={`flex flex-wrap items-end gap-2 transition-opacity ${pending ? "opacity-60" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
      onChange={(e) => {
        const el = e.target as unknown as HTMLInputElement;
        clearTimeout(timer.current);
        if (el.tagName === "SELECT") apply();
        else timer.current = setTimeout(apply, el.type === "date" ? 700 : 400);
      }}
    >
      {children}
      <button type="submit" className="sr-only">
        Apply
      </button>
    </form>
  );
}
