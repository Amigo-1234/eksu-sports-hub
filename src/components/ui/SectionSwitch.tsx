import { IntentLink } from "./IntentLink";

const SECTIONS = [
  { key: "news", href: "/news", label: "News" },
  { key: "media", href: "/media", label: "Media" },
] as const;

/** News | Media: the two halves of the site's coverage, one tap apart at the top of both pages. */
export function SectionSwitch({ active }: { active: (typeof SECTIONS)[number]["key"] }) {
  return (
    <nav aria-label="News and media" className="pt-3 sm:pt-5">
      <ul className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-subtle p-1 sm:w-72">
        {SECTIONS.map((s) => (
          <li key={s.key}>
            <IntentLink
              href={s.href}
              aria-current={s.key === active ? "page" : undefined}
              className={`flex h-10 items-center justify-center rounded-lg font-display text-[17px] font-bold tracking-[0.02em] uppercase transition-colors ${
                s.key === active ? "bg-brand-700 text-white" : "text-ink-muted hover:bg-surface hover:text-ink"
              }`}
            >
              {s.label}
            </IntentLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
