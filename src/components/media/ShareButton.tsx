"use client";

import { useState } from "react";
import { CheckIcon, ShareIcon } from "@/components/ui/icons";
import { absoluteUrl, SITE_NAME } from "@/lib/seo";

/** Opens the phone's share sheet; on browsers without one, copies the link. */
export function ShareButton({ path, title, className }: { path: string; title: string; className: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = absoluteUrl(path);
    try {
      if (navigator.share) return await navigator.share({ title, text: `${title} — ${SITE_NAME}`, url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* cancelled or blocked */
    }
  };
  return (
    <button type="button" onClick={share} className={className} aria-live="polite">
      {copied ? <CheckIcon size={16} className="text-win" /> : <ShareIcon size={16} />}
      {copied ? "Link copied" : "Share"}
    </button>
  );
}
