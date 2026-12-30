import Link from "next/link";
import { AlertIcon } from "@/components/ui/icons";

/** Tells fans that a table or list is still missing matches. Renders nothing when it is complete. */
export function RecordNote({ text, href, linkLabel = "See the matches" }: { text: string | null; href?: string; linkLabel?: string }) {
  if (!text) return null;
  return (
    <p role="note" className="mt-2 flex gap-2 px-1 text-xs font-medium text-ink-muted">
      <AlertIcon size={15} className="mt-px shrink-0 text-warn" />
      <span>
        {text}
        {href && (
          <>
            {" "}
            <Link href={href} className="font-bold text-brand-fg underline">
              {linkLabel}
            </Link>
          </>
        )}
      </span>
    </p>
  );
}
