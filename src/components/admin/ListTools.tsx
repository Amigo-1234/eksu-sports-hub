import Link from "next/link";
import type { ReactNode } from "react";
import { NavIcon } from "./NavIcon";
import { btn, inputCls, selectCls } from "./ui";

/** Compact controls for FilterForm: the label is spoken, the first option names the filter. */
export function FilterSearch({ name = "q", value, placeholder, className = "w-full sm:w-64" }: { name?: string; value?: string; placeholder: string; className?: string }) {
  return (
    <span className={`relative ${className}`}>
      <NavIcon name="search" size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-faint" />
      <input type="search" name={name} defaultValue={value} placeholder={placeholder} aria-label={placeholder} maxLength={60} autoComplete="off" className={`${inputCls} pl-8!`} />
    </span>
  );
}

export function FilterSelect({ name, value, all, options, className = "w-[calc(50%-0.25rem)] sm:w-44" }: { name: string; value?: string; all: string; options: { value: string; label: string }[]; className?: string }) {
  return (
    <select name={name} defaultValue={value ?? ""} aria-label={all} className={`${selectCls} ${className} ${value ? "border-brand-500! font-semibold" : ""}`}>
      <option value="">{all}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** What is being filtered, each with its own remove link. Hidden when nothing is. */
export function ActiveFilters({ chips, clear }: { chips: { label: string; href: string }[]; clear: string }) {
  if (!chips.length) return null;
  return (
    <ul aria-label="Active filters" className="mt-2 flex flex-wrap items-center gap-1.5">
      {chips.map((c) => (
        <li key={c.label}>
          <Link href={c.href} scroll={false} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-brand-50 px-2 text-[12.5px] font-medium text-brand-fg hover:bg-brand-100 lg:h-6.5">
            {c.label}
            <span aria-hidden="true">×</span>
            <span className="sr-only">(remove filter)</span>
          </Link>
        </li>
      ))}
      <li>
        <Link href={clear} scroll={false} className="inline-flex h-8 items-center px-1.5 text-[12.5px] font-medium text-ink-muted underline hover:text-ink lg:h-6.5">
          Clear all
        </Link>
      </li>
    </ul>
  );
}

/** Address with some filters changed; empty ones disappear and paging starts again. */
export function withQuery(path: string, now: Record<string, string | undefined>, change: Record<string, string | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...now, page: undefined, ...change })) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

export function Pager({ page, size, total, href, noun }: { page: number; size: number; total: number; href: (page: number) => string; noun: string }) {
  const pages = Math.max(1, Math.ceil(total / size));
  const from = total ? (page - 1) * size + 1 : 0;
  return (
    <nav aria-label="Pages" className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[13px] text-ink-muted">
      <p className="tabular-nums">
        {total <= size && page === 1 ? `${total.toLocaleString("en")} ${noun}` : `${from.toLocaleString("en")}–${Math.min(page * size, total).toLocaleString("en")} of ${total.toLocaleString("en")} ${noun}`}
      </p>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <Step to={page > 1 ? href(page - 1) : null}>Previous</Step>
          <span className="tabular-nums">
            Page {page} of {pages}
          </span>
          <Step to={page < pages ? href(page + 1) : null}>Next</Step>
        </div>
      )}
    </nav>
  );
}
function Step({ to, children }: { to: string | null; children: ReactNode }) {
  return to ? (
    <Link href={to} className={btn.small}>
      {children}
    </Link>
  ) : (
    <span aria-hidden="true" className={`${btn.small} pointer-events-none opacity-40`}>
      {children}
    </span>
  );
}

/** One line after something worked, with where to go next. */
export function Notice({ children, action, tone = "ok" }: { children: ReactNode; action?: ReactNode; tone?: "ok" | "bad" | "warn" }) {
  const cls = { ok: "border-win/35 bg-win/8", bad: "border-loss/35 bg-live-soft", warn: "border-warn/35 bg-warn-soft" }[tone];
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={`mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border px-3 py-2 text-sm ${cls}`}>
      <span className="min-w-0 flex-1 basis-60 font-medium">{children}</span>
      {action && <span className="flex flex-wrap gap-2">{action}</span>}
    </div>
  );
}
