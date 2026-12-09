import Link from "next/link";
import type { ReactNode } from "react";
import type { MatchStatus } from "@/lib/admin/types";

/* Shared admin styling. Tokens come from globals.css. */
export const inputCls =
  "h-11 w-full min-w-0 rounded-xl border border-line-strong bg-surface px-3.5 text-sm text-ink shadow-[0_1px_1px_rgba(0,0,0,0.03)] transition placeholder:text-ink-faint focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none disabled:bg-subtle";
export const selectCls = `${inputCls} pr-8`;
const press = "transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100";
export const btn = {
  primary: `inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-700 px-4.5 text-sm font-bold text-white shadow-[0_1px_2px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-brand-800 ${press}`,
  secondary: `inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface px-4 text-sm font-bold text-ink shadow-[0_1px_1px_rgba(0,0,0,0.04)] hover:border-ink-faint hover:bg-subtle ${press}`,
  danger: `inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-live px-4 text-sm font-bold text-white shadow-sm hover:bg-loss ${press}`,
  ghost: `inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50 ${press}`,
  small: `inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 text-[13px] font-semibold text-ink hover:border-ink-faint hover:bg-subtle ${press}`,
};

export function PageTitle({ title, description, actions, back }: { title: string; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6">
      {back && (
        <Link href={back.href} className="mb-3 inline-flex h-8 items-center gap-1 rounded-full bg-surface px-3 text-[13px] font-semibold text-ink-muted ring-1 ring-line transition hover:text-brand-700 hover:ring-brand-300">
          ← {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[26px] leading-tight font-extrabold tracking-tight break-words sm:text-[30px]">{title}</h1>
          {description && <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Card({ title, description, actions, children, id, className = "" }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; id?: string; className?: string }) {
  return (
    <section
      id={id}
      className={`min-w-0 scroll-mt-20 rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.10)] ${className}`}
      aria-labelledby={id && title ? `${id}-title` : undefined}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-2 px-5 pt-4 pb-1">
          <div className="min-w-0">
            {title && (
              <h2 id={id ? `${id}-title` : undefined} className="text-[16px] leading-tight font-bold tracking-tight">
                {title}
              </h2>
            )}
            {description && <p className="mt-1 text-[13px] text-ink-muted">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      <div className="px-5 pt-3 pb-5">{children}</div>
    </section>
  );
}

export { Field } from "./Field";

export function Check({ name, label, defaultChecked, hint }: { name: string; label: string; defaultChecked?: boolean; hint?: string }) {
  return (
    <label className="flex min-h-11 items-start gap-3 py-1">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-5 shrink-0 accent-brand-700" />
      <span className="text-sm">
        <span className="font-bold">{label}</span>
        {hint && <span className="block text-xs text-ink-muted">{hint}</span>}
      </span>
    </label>
  );
}

type Tone = "neutral" | "live" | "ok" | "warn" | "bad" | "brand" | "muted";
const TONES: Record<Tone, string> = {
  neutral: "bg-subtle text-ink ring-line-strong",
  live: "bg-live text-white ring-live",
  ok: "bg-win/10 text-win ring-win/25",
  warn: "bg-warn-soft text-warn ring-warn/25",
  bad: "bg-live-soft text-loss ring-loss/25",
  brand: "bg-brand-50 text-brand-700 ring-brand-200",
  muted: "bg-surface text-ink-muted ring-line",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[12px] font-semibold whitespace-nowrap ring-1 ring-inset ${TONES[tone]}`}>
      {children}
    </span>
  );
}

const STATUS: Record<MatchStatus, { label: string; tone: Tone }> = {
  SCHEDULED: { label: "Scheduled", tone: "neutral" },
  "1H": { label: "Live · 1st half", tone: "live" },
  HT: { label: "Half-time", tone: "warn" },
  "2H": { label: "Live · 2nd half", tone: "live" },
  FT: { label: "Full-time", tone: "muted" },
  POSTPONED: { label: "Postponed", tone: "warn" },
  CANCELLED: { label: "Cancelled", tone: "bad" },
  ABANDONED: { label: "Abandoned", tone: "bad" },
};

export function StatusBadge({ status }: { status: MatchStatus }) {
  const s = STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
export const statusLabel = (s: MatchStatus) => STATUS[s].label;

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong bg-subtle/40 px-4 py-9 text-center">
      <span className="mx-auto mb-2 grid size-10 place-items-center rounded-full bg-surface text-ink-faint ring-1 ring-line" aria-hidden="true">
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 7h16M4 12h10M4 17h7" />
        </svg>
      </span>
      <p className="font-bold">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-sm text-ink-muted">{children}</div>}
      {action && <div className="mt-3 flex justify-center">{action}</div>}
    </div>
  );
}

/** Horizontal scroll stays inside the table, never on the page. */
export function TableWrap({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="relative -mx-5 overflow-x-auto px-5" role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}
export const th = "px-2.5 py-2.5 text-left text-[12px] font-semibold text-ink-faint whitespace-nowrap first:pl-0 last:pr-0";
export const td = "px-2.5 py-3 align-top text-sm first:pl-0 last:pr-0";

export function Swatch({ color }: { color: string }) {
  return <span className="inline-block size-4 shrink-0 rounded-sm border border-line-strong" style={{ background: color }} aria-hidden="true" />;
}
