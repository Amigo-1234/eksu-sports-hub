import Link from "next/link";
import type { ReactNode } from "react";
import type { MatchStatus } from "@/lib/admin/types";

/* Shared admin styling. Tokens come from globals.css (.admin-theme); --ctl-h is 44px on phones, 36px on a PC. */
export const inputCls =
  "h-(--ctl-h) w-full min-w-0 rounded-lg border border-line-strong bg-surface px-3 text-[16px] text-ink transition-colors placeholder:text-ink-faint focus:border-brand-500 focus:ring-3 focus:ring-brand-500/20 focus:outline-none disabled:bg-subtle disabled:text-ink-muted aria-invalid:border-loss lg:text-sm";
export const selectCls = `${inputCls} pr-8`;
const press = "transition-colors disabled:cursor-not-allowed disabled:opacity-60";
export const btn = {
  primary: `inline-flex h-(--ctl-h) items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-3.5 text-sm font-semibold whitespace-nowrap text-white hover:bg-brand-800 ${press}`,
  secondary: `inline-flex h-(--ctl-h) items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 text-sm font-semibold text-ink hover:border-ink-faint hover:bg-subtle ${press}`,
  danger: `inline-flex h-(--ctl-h) items-center justify-center gap-1.5 rounded-lg bg-loss px-3.5 text-sm font-semibold text-white hover:bg-live ${press}`,
  ghost: `inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-brand-fg hover:bg-brand-50 lg:h-8 ${press}`,
  small: `inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2.5 text-[13px] font-semibold text-ink hover:border-ink-faint hover:bg-subtle lg:h-8 ${press}`,
};

/** Page heading. `back` is shown on phones; on a PC the toolbar shows where you are. */
export function PageTitle({ title, description, actions, back }: { title: string; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-4">
      {back && (
        <Link href={back.href} className="mb-1 inline-flex h-9 items-center gap-1 text-[13px] font-semibold text-brand-fg hover:underline lg:hidden">
          ← {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-80">
          <h1 className="text-xl leading-tight font-bold tracking-tight break-words lg:text-[22px]">{title}</h1>
          {description && <div className="mt-1 max-w-3xl text-[13px] leading-relaxed text-ink-muted">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Card({ title, description, actions, children, id, className = "" }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; id?: string; className?: string }) {
  return (
    <section id={id} className={`min-w-0 scroll-mt-20 rounded-card border border-line bg-surface ${className}`} aria-labelledby={id && title ? `${id}-title` : undefined}>
      {(title || actions) && (
        <div className={`flex min-h-11 flex-wrap justify-between gap-x-4 gap-y-1.5 border-b border-line px-4 py-1.5 ${description ? "items-start" : "items-center"}`}>
          <div className="min-w-0 py-0.5">
            {title && (
              <h2 id={id ? `${id}-title` : undefined} className="text-sm leading-6 font-bold">
                {title}
              </h2>
            )}
            {description && <p className="max-w-3xl text-[13px] text-ink-muted">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      <div className="px-4 py-3.5">{children}</div>
    </section>
  );
}

export { Field } from "./Field";

export function Check({ name, label, defaultChecked, hint }: { name: string; label: string; defaultChecked?: boolean; hint?: string }) {
  return (
    <label className="flex min-h-11 items-start gap-3 py-1">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-5 shrink-0 accent-brand-700" />
      <span className="text-sm">
        <span className="font-semibold">{label}</span>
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
    <span className={`inline-flex h-5.5 shrink-0 items-center rounded-md px-2 text-[12px] font-semibold whitespace-nowrap ring-1 ring-inset ${TONES[tone]}`}>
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
    <div className="px-4 py-8 text-center">
      <p className="text-sm font-semibold">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-[13px] text-ink-muted">{children}</div>}
      {action && <div className="mt-3 flex justify-center">{action}</div>}
    </div>
  );
}

/** Horizontal scroll stays inside the table, never on the page. */
export function TableWrap({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="relative -mx-4 overflow-x-auto px-4" role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}
export const th = "px-2.5 py-2 text-left text-[12px] font-semibold text-ink-faint whitespace-nowrap first:pl-0 last:pr-0";
export const td = "px-2.5 py-2 align-middle text-sm first:pl-0 last:pr-0";

export function Swatch({ color }: { color: string }) {
  return <span className="inline-block size-4 shrink-0 rounded-sm border border-line-strong" style={{ background: color }} aria-hidden="true" />;
}
