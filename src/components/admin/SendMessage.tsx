"use client";

import { useState } from "react";
import { btn } from "./ui";

/** Copy a ready message, or open WhatsApp with it. The admin chooses the contact and sends it. */
export function SendMessage({ text, label }: { text: string; label: string }) {
  const [result, setResult] = useState<{ text: string; ok: boolean } | null>(null);
  const state = result?.text === text ? (result.ok ? "copied" : "failed") : "";
  return (
    <span className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={btn.small}
        aria-label={label}
        onClick={() =>
          navigator.clipboard.writeText(text).then(
            () => setResult({ text, ok: true }),
            () => setResult({ text, ok: false }),
          )
        }
      >
        {state === "copied" ? "Copied" : "Copy message"}
      </button>
      <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className={btn.small}>
        WhatsApp
      </a>
      <span role="status" className="text-xs text-loss empty:hidden">
        {state === "failed" ? "Copying is blocked. Use WhatsApp instead." : ""}
      </span>
    </span>
  );
}

/** A message for the organisers about the matches listed on the screen. */
export function AskOrganisers({ text, count, max }: { text: string; count: number; max: number }) {
  return (
    <details className="mt-3 rounded-lg border border-line px-3 py-1">
      <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold lg:min-h-8">Ask someone for these</summary>
      <p className="mt-2 text-sm text-ink-muted">
        {count > max ? `The message has the ${max} newest of ${count} matches. Choose a competition for a shorter one. ` : ""}Send it to the organiser or a captain. When it comes back filled in, paste it above.
      </p>
      <p className="my-3 max-h-72 overflow-y-auto rounded-lg border border-line bg-subtle p-3 text-sm break-words whitespace-pre-line">{text}</p>
      <SendMessage text={text} label="Copy message for the organisers" />
    </details>
  );
}
