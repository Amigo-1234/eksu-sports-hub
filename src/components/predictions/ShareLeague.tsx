"use client";

import { useState } from "react";
import { DownloadIcon, LinkIcon, ShareIcon } from "@/components/ui/icons";

/** Share my standing (WhatsApp / phone share sheet), download my card, copy the invite link. */
export function ShareLeague({
  text,
  url,
  cardHref,
}: {
  text: string;
  url: string;
  cardHref: string | null;
}) {
  const [copied, setCopied] = useState(false);
  const wa = `https://wa.me/?text=${encodeURIComponent(text)}`;

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ text, url });
        return;
      } catch {
        return; // cancelled
      }
    }
    window.open(wa, "_blank", "noopener");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked */
    }
  }

  const btn =
    "inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm font-bold text-ink transition hover:border-brand-500 active:scale-[0.97]";
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={share}
        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#25D366] px-4 text-sm font-extrabold text-[#06301a] shadow-sm transition hover:brightness-95 active:scale-[0.97]"
      >
        <ShareIcon size={16} /> Challenge friends
      </button>
      {cardHref && (
        <a href={cardHref} download="my-prediction-card.png" className={btn}>
          <DownloadIcon size={16} /> My card
        </a>
      )}
      <button type="button" onClick={copy} className={btn} aria-live="polite">
        <LinkIcon size={16} /> {copied ? "Link copied" : "Copy invite link"}
      </button>
    </div>
  );
}
