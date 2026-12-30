"use client";

import { useState } from "react";
import { photoRequest } from "@/lib/admin/photo-request";
import { btn } from "./ui";

/** Copy the permission message, or open WhatsApp with it. The admin chooses the contact and sends it. */
export function PhotoRequest({ player, team }: { player: string | null; team: string }) {
  const [state, setState] = useState<"" | "copied" | "failed">("");
  const text = photoRequest(player, team);
  return (
    <span className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={btn.small}
        aria-label={player ? `Copy message for ${player}` : "Copy message for the whole team"}
        onClick={() =>
          navigator.clipboard.writeText(text).then(
            () => setState("copied"),
            () => setState("failed"),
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
