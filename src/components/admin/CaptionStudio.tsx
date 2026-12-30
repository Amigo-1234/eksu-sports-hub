"use client";

import { useRef, useState } from "react";
import { CHANNELS, CONTENT_NOTES_MAX, TONES, type Captions, type CaptionSource, type Channel, type Tone } from "@/lib/ai/content";
import { btn, inputCls, selectCls } from "./ui";

/*
 * Captions and video descriptions for a match, story, media post or player.
 * Opens with a text built from the official record (no AI, instant). "Rewrite
 * with AI" offers another wording for every channel in one request. Everything
 * is editable; nothing is saved or posted from here.
 */

interface Reply {
  captions: Captions;
  facts: string[];
  missing: string[];
  check: string[];
  canAi: boolean;
  why: string | null;
  mock?: boolean;
}

async function ask(body: object): Promise<{ ok: true; data: Reply } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/admin/ai-content", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => null);
    return d?.ok ? { ok: true, data: d } : { ok: false, error: d?.error ?? "The server did not answer. Try again." };
  } catch {
    return { ok: false, error: "No connection to the server. Check your internet and try again." };
  }
}

export function CaptionButton({
  source,
  label = "Write caption",
  hint,
  className = btn.secondary,
  onUse,
}: {
  source: CaptionSource | (() => CaptionSource);
  label?: string;
  hint?: string;
  className?: string;
  /** Puts a text into the form it was opened from. */
  onUse?: (channel: Channel, text: string) => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const about = useRef<CaptionSource | null>(null);
  const [reply, setReply] = useState<Reply | null>(null);
  const [ready, setReady] = useState<Captions>({});
  const [texts, setTexts] = useState<Captions>({});
  const [byAi, setByAi] = useState(false);
  const [channel, setChannel] = useState<Channel>("whatsapp");
  const [tone, setTone] = useState<Tone>("professional");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<"" | "load" | "ai">("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);

  async function open() {
    about.current = typeof source === "function" ? source() : source;
    box.current?.showModal();
    setBusy("load");
    setError("");
    setDone("");
    setByAi(false);
    setReply(null);
    setTexts({});
    const r = await ask({ task: "captions", source: about.current });
    setBusy("");
    if (!r.ok) return setError(r.error);
    setReply(r.data);
    setReady(r.data.captions);
    setTexts(r.data.captions);
    const first: Channel = r.data.captions.title !== undefined && onUse ? "title" : onUse ? "short" : "whatsapp";
    setChannel(first);
  }

  async function rewrite() {
    setBusy("ai");
    setError("");
    setDone("");
    const r = await ask({ task: "captions", source: about.current, ai: true, tone, notes });
    setBusy("");
    if (!r.ok) return setError(r.error);
    setReply(r.data);
    setTexts(r.data.captions);
    setByAi(true);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(texts[channel] ?? "");
      setDone("Copied");
    } catch {
      area.current?.select();
      setDone("Press copy on your keyboard");
    }
  }

  async function share() {
    try {
      await navigator.share({ text: texts[channel] ?? "" });
    } catch {
      /* cancelled */
    }
  }

  const channels = (Object.keys(CHANNELS) as Channel[]).filter((c) => texts[c] !== undefined);
  const text = texts[channel] ?? "";
  // X counts any link as 23 characters.
  const length = channel === "x" ? text.replace(/https?:\/\/\S+/g, "x".repeat(23)).length : text.length;
  const tooLong = length > CHANNELS[channel].max;

  return (
    <>
      <button type="button" className={className} onClick={() => void open()}>
        {label}
      </button>
      <dialog ref={box} aria-label={label} className="m-auto max-h-[92dvh] w-[min(40rem,94vw)] overflow-y-auto rounded-2xl bg-surface p-0 text-ink backdrop:bg-black/60">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2.5">
          <h2 className="text-[16px] font-bold">{label}</h2>
          <button type="button" onClick={() => box.current?.close()} className={btn.small}>Close</button>
        </div>
        <div className="space-y-4 p-4">
          {busy === "load" && <p role="status" className="py-8 text-center text-sm text-ink-muted">Reading the record…</p>}
          {reply && (
            <>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Where it is for">
                {channels.map((c) => (
                  <button key={c} type="button" aria-pressed={channel === c} onClick={() => (setChannel(c), setDone(""))} className={`h-9 rounded-full px-3 text-[13px] font-bold ring-1 transition ${channel === c ? "bg-brand-700 text-white ring-brand-700" : "bg-surface text-ink ring-line-strong hover:bg-subtle"}`}>
                    {CHANNELS[c].label}
                  </button>
                ))}
              </div>
              <div>
                <textarea ref={area} aria-label={`${CHANNELS[channel].label} text`} value={text} onChange={(e) => (setTexts({ ...texts, [channel]: e.target.value }), setDone(""))} rows={channel === "title" || channel === "short" ? 3 : 9} className={`${inputCls} h-auto py-2.5 text-base leading-relaxed`} />
                <p className="mt-1 flex justify-between gap-3 text-xs text-ink-muted">
                  <span>{byAi ? "Written by Gemini. Read it before you post it." : "Built from the official record, without AI."}</span>
                  <span className={`shrink-0 tabular-nums ${tooLong ? "font-bold text-loss" : ""}`}>{length}/{CHANNELS[channel].max}</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={btn.primary} disabled={!text.trim()} onClick={() => void copy()}>Copy</button>
                {typeof navigator !== "undefined" && "share" in navigator && <button type="button" className={btn.secondary} disabled={!text.trim()} onClick={() => void share()}>Share</button>}
                {onUse && (
                  <button type="button" className={btn.secondary} disabled={!text.trim()} onClick={() => (onUse(channel, text), setDone(channel === "title" ? "Title filled in" : "Caption filled in"))}>
                    {channel === "title" ? "Use as title" : "Use as caption"}
                  </button>
                )}
                {byAi && <button type="button" className={btn.ghost} onClick={() => (setTexts(ready), setByAi(false), setReply({ ...reply, check: [] }))}>Back to ready-made</button>}
                <span role="status" className="text-sm font-semibold text-win">{done}</span>
              </div>
              {(reply.check.length > 0 || reply.missing.length > 0) && (
                <div className="rounded-xl border border-warn/40 bg-warn-soft px-3 py-2 text-sm">
                  <p className="font-bold text-warn">Check before posting</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {[...reply.check, ...reply.missing].map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </div>
              )}
              {reply.canAi ? (
                <fieldset disabled={busy !== ""} className="space-y-3 rounded-xl border border-line bg-subtle p-3">
                  <legend className="sr-only">Another wording</legend>
                  <div>
                    <label htmlFor="cap-tone" className="mb-1 block text-sm font-bold">Tone</label>
                    <select id="cap-tone" value={tone} onChange={(e) => setTone(e.target.value as Tone)} className={selectCls}>
                      {Object.entries(TONES).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cap-notes" className="mb-1 block text-sm font-bold">Facts to add <span className="font-normal text-ink-muted">(optional)</span></label>
                    <textarea id="cap-notes" rows={2} value={notes} maxLength={CONTENT_NOTES_MAX} onChange={(e) => setNotes(e.target.value)} className={`${inputCls} h-auto py-2`} />
                    <p className="mt-1 text-xs text-ink-muted">Registered players&apos; names, phone numbers and emails are hidden from Google. Leave other people&apos;s private details out.</p>
                  </div>
                  <button type="button" className={btn.secondary} onClick={() => void rewrite()}>{busy === "ai" ? "Writing…" : byAi ? "Try another wording" : "Rewrite with AI"}</button>
                </fieldset>
              ) : (
                reply.why && <p className="text-xs text-ink-muted">{reply.why}</p>
              )}
              {reply.facts.length > 0 && (
                <details className="text-sm">
                  <summary className="cursor-pointer font-semibold text-brand-700">Facts used</summary>
                  <ul className="mt-1 space-y-0.5 text-ink-muted">
                    {reply.facts.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </details>
              )}
              {hint && <p className="text-xs text-ink-muted">{hint}</p>}
            </>
          )}
          {error && <p role="alert" className="rounded-lg border border-loss/40 bg-live-soft px-3 py-2 text-sm font-semibold text-loss">{error}</p>}
        </div>
      </dialog>
    </>
  );
}
