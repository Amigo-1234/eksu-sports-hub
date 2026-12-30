"use client";

import { useState } from "react";
import { REQUEST_MAX, TONES, type AnnounceDraft, type Tone } from "@/lib/ai/content";
import { DEFAULT_CONTENT, type AnnouncementContent } from "@/lib/announcements";
import { btn, inputCls, selectCls } from "../ui";

/**
 * "Help me write": one sentence in, the card's fields filled out. Only changes
 * the form; the card is saved, exported and printed exactly as before.
 */
export function AnnouncementHelper({ content, onChange }: { content: AnnouncementContent; onChange: (c: AnnouncementContent) => void }) {
  const [request, setRequest] = useState("");
  const [tone, setTone] = useState<Tone>("formal");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState<string[] | null>(null);
  const [before, setBefore] = useState<AnnouncementContent | null>(null);

  async function write() {
    const changed = content.title !== DEFAULT_CONTENT.title || content.body !== DEFAULT_CONTENT.body;
    if (changed && !window.confirm("Replace the wording on this card? You can undo this.")) return;
    setBusy(true);
    setError("");
    setNotes(null);
    try {
      const res = await fetch("/api/admin/ai-content", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ task: "announcement", ai: true, tone, notes: request }) });
      const d = await res.json().catch(() => null);
      if (!d?.ok) return setError(d?.error ?? "The server did not answer. Try again, or fill in the card yourself.");
      const draft = d.draft as AnnounceDraft;
      setBefore(content);
      // The sign-off stays as it was unless the request named another one.
      onChange({ ...content, ...draft, issuedBy: draft.issuedBy || content.issuedBy, issuedRole: draft.issuedBy ? draft.issuedRole : draft.issuedRole || content.issuedRole, contact: draft.contact || content.contact });
      setNotes([...(d.check as string[]), ...(d.missing as string[]).map((x) => `Not given: ${x}`)]);
    } catch {
      setError("No connection to the server. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <summary className="cursor-pointer text-[15px] font-bold">Help me write</summary>
      <div className="mt-3 space-y-3">
        <div>
          <label htmlFor="an-request" className="mb-1 block text-sm font-bold">What do you want to announce?</label>
          <textarea id="an-request" rows={3} maxLength={REQUEST_MAX} value={request} onChange={(e) => setRequest(e.target.value)} placeholder="e.g. Announce that VC Cup fixtures will be released next week." className={`${inputCls} h-auto py-2.5 text-base`} />
          <p className="mt-1 text-xs text-ink-muted">Include every date, time and place you want on the card. Nothing is guessed. Registered players&apos; names, phone numbers and emails are hidden from Google.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 basis-44">
            <label htmlFor="an-tone" className="mb-1 block text-sm font-bold">Tone</label>
            <select id="an-tone" value={tone} onChange={(e) => setTone(e.target.value as Tone)} className={selectCls}>
              {Object.entries(TONES).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>
          <button type="button" className={btn.primary} disabled={busy || request.trim().length < 10} onClick={() => void write()}>{busy ? "Writing…" : "Write the card"}</button>
          {before && (
            <button type="button" className={btn.secondary} disabled={busy} onClick={() => (onChange(before), setBefore(null), setNotes(null))}>Undo</button>
          )}
        </div>
        {error && <p role="alert" className="text-sm font-semibold text-loss">{error}</p>}
        {notes && (
          <div role="status" className="rounded-xl border border-line bg-subtle px-3 py-2 text-sm">
            <p className="font-bold">The card is filled in below. Check it, then save.</p>
            {notes.length > 0 && (
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {notes.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </details>
  );
}
