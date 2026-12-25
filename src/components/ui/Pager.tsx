import { pageWindow } from "@/lib/paging";
import { ChevronRightIcon } from "./icons";
import { IntentLink as Link } from "./IntentLink";

const cell = "inline-flex h-11 min-w-11 items-center justify-center rounded-full border px-3 text-sm font-bold tabular-nums";

/** Numbered pages as plain links: crawlable, shareable, and usable without JavaScript. */
export function Pager({ label, page, pages, href }: { label: string; page: number; pages: number; href: (page: number) => string }) {
  if (pages <= 1) return null;
  const step = (to: number, text: string, back: boolean) =>
    to >= 1 && to <= pages ? (
      <Link href={href(to)} rel={back ? "prev" : "next"} aria-label={text} className={`${cell} border-line-strong bg-surface hover:border-ink-faint`}>
        <ChevronRightIcon size={16} className={back ? "rotate-180" : ""} />
      </Link>
    ) : (
      <span aria-hidden="true" className={`${cell} border-line text-ink-faint opacity-40`}>
        <ChevronRightIcon size={16} className={back ? "rotate-180" : ""} />
      </span>
    );
  return (
    <nav aria-label={label} className="mt-5 flex items-center justify-center gap-1.5">
      {step(page - 1, "Previous page", true)}
      {pageWindow(page, pages).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} aria-hidden="true" className="px-0.5 text-ink-faint">
            …
          </span>
        ) : (
          <Link
            key={p}
            href={href(p)}
            aria-label={`Page ${p}`}
            aria-current={p === page ? "page" : undefined}
            className={`${cell} ${p === page ? "border-brand-700 bg-brand-700 text-white" : "border-line-strong bg-surface hover:border-ink-faint"}`}
          >
            {p}
          </Link>
        ),
      )}
      {step(page + 1, "Next page", false)}
    </nav>
  );
}
