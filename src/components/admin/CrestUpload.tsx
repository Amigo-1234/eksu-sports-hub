"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { btn } from "./ui";

/**
 * Upload or remove a team's crest. The server squares it onto a transparent
 * PNG; it appears on every public page within a few seconds.
 */
export function CrestUpload({ teamId, teamName, current, builtIn }: { teamId: string; teamName: string; current: string | null; builtIn: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const shown = current ?? builtIn;

  async function send(fd: FormData) {
    setBusy(true);
    setMsg(null);
    fd.set("team_id", teamId);
    try {
      const res = await fetch("/api/admin/team-crest", { method: "POST", body: fd });
      const out = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !out.ok) setMsg({ ok: false, text: out.error ?? "The crest could not be saved. Try again." });
      else {
        setMsg({ ok: true, text: fd.get("remove") === "1" ? "Crest removed." : "Crest saved. It now shows across the site." });
        router.refresh();
      }
    } catch {
      setMsg({ ok: false, text: "No connection. Try again." });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-canvas">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element -- admin preview of a just-uploaded file
          <img src={shown} alt={`${teamName} crest`} className="size-full object-contain" />
        ) : (
          <span className="px-2 text-center text-xs text-ink-muted">No crest</span>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <label className={`${btn.primary} cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
          {busy ? "Saving…" : shown ? "Upload a new crest" : "Upload crest"}
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const fd = new FormData();
              fd.set("file", f);
              void send(fd);
            }}
          />
        </label>
        {current && (
          <button
            type="button"
            className={`${btn.small} ml-2`}
            disabled={busy}
            onClick={() => {
              if (!confirm(`Remove the uploaded crest for ${teamName}?`)) return;
              const fd = new FormData();
              fd.set("remove", "1");
              void send(fd);
            }}
          >
            Remove
          </button>
        )}
        <p className="text-xs text-ink-muted">PNG with a transparent background looks best. Max 5 MB; it is squared automatically.</p>
        {msg && (
          <p role="status" className={`text-sm font-semibold ${msg.ok ? "text-win" : "text-loss"}`}>
            {msg.text}
          </p>
        )}
      </div>
    </div>
  );
}
