import { ChevronRightIcon } from "./icons";

/**
 * The site's "go" mark for text links and buttons: a small round chevron badge in
 * the link's own colour that nudges forward on hover (give the parent `group`).
 * Replaces plain → / › characters.
 */
export function GoArrow({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`ml-1.5 inline-grid size-[1.2em] shrink-0 place-items-center rounded-full bg-current/12 align-[-0.22em] transition-transform duration-150 group-hover:translate-x-0.5 ${className}`}
    >
      <ChevronRightIcon size={11} strokeWidth={3} />
    </span>
  );
}
