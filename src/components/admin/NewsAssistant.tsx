"use client";

import Image from "next/image";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ARTICLE_TYPES,
  LENGTHS,
  NEWS_AI_MAX_PHOTOS,
  NEWS_AI_NOTES_MAX,
  type AiDraft,
  type ArticleLength,
  type ArticleType,
  type TransformField,
  type TransformOp,
} from "@/lib/news/ai/core";
import { newsImageUrl, type NewsImage } from "@/lib/news/media";
import { useNewsPhotos } from "./NewsPhotos";
import { btn, inputCls, selectCls } from "./ui";

/*
 * AI Newsroom (Gemini) inside the story editor. It only fills the form: the
 * admin reviews everything and presses Save draft / Publish themselves.
 * Every AI change can be undone. Form fields stay plain (uncontrolled) inputs,
 * so the editor works exactly as before when the AI is unavailable.
 */

export interface AiStatus {
  mode: "live" | "mock" | "off";
  model: string;
  usedToday: number;
  adminDailyLimit: number;
  /** Google bills this server: names and photos may be sent. */
  paid: boolean;
}

type FieldName = "title" | "summary" | "body" | "category" | "seo_title" | "seo_description" | "slug" | "match_id" | "competition_id";
type Snapshot = { label: string; values: Partial<Record<FieldName, string>>; teams?: string[]; players?: string[]; photos?: NewsImage[] };

interface Ctx {
  status: AiStatus;
  busy: string | null;
  usedToday: number;
  notes: string;
  setNotes: (s: string) => void;
  error: string | null;
  transform: (field: TransformField, op: TransformOp) => Promise<void>;
  generate: (type: ArticleType, length: ArticleLength) => Promise<void>;
  spotlight: (playerId: string) => Promise<void>;
  result: { draft: AiDraft; mock: boolean } | null;
  info: string | null;
  undo: Snapshot | null;
  undoLast: () => void;
  root: React.RefObject<HTMLDivElement | null>;
}
const AiContext = createContext<Ctx | null>(null);
const useAi = () => {
  const c = useContext(AiContext);
  if (!c) throw new Error("useAi needs NewsAiProvider");
  return c;
};

/* -------- reading and writing the (uncontrolled) story form -------- */

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
function formOf(root: HTMLElement | null): HTMLFormElement | null {
  return root?.closest("form") ?? null;
}
function control(form: HTMLFormElement | null, name: string): Control | null {
  const el = form?.elements.namedItem(name);
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement ? el : null;
}
const read = (form: HTMLFormElement | null, name: string) => control(form, name)?.value ?? "";
function write(form: HTMLFormElement | null, name: string, value: string) {
  const el = control(form, name);
  if (!el) return;
  if (el instanceof HTMLSelectElement && ![...el.options].some((o) => o.value === value)) return;
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
function selected(form: HTMLFormElement | null, name: string): string[] {
  const el = control(form, name);
  return el instanceof HTMLSelectElement ? [...el.selectedOptions].map((o) => o.value) : [];
}
function setSelected(form: HTMLFormElement | null, name: string, ids: string[]) {
  const el = control(form, name);
  if (el instanceof HTMLSelectElement) for (const o of el.options) o.selected = ids.includes(o.value);
}

/* ------------------------------ provider ------------------------------ */

export function NewsAiProvider({ status, storageKey, children }: { status: AiStatus; storageKey: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [photos, setPhotos] = useNewsPhotos();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [notes, setNotesState] = useState("");
  const [result, setResult] = useState<Ctx["result"]>(null);
  const [undo, setUndo] = useState<Snapshot | null>(null);
  const [usedToday, setUsedToday] = useState(status.usedToday);
  const key = `news-ai-notes:${storageKey}`;

  // Notes survive a refresh on the phone (kept in this browser only, never saved with the story).
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from this browser
      if (saved) setNotesState(saved);
    } catch {}
  }, [key]);
  const setNotes = (s: string) => {
    setNotesState(s);
    try {
      if (s) localStorage.setItem(key, s);
      else localStorage.removeItem(key);
    } catch {}
  };

  const context = () => {
    const form = formOf(root.current);
    return {
      form,
      base: {
        notes,
        matchId: read(form, "match_id") || null,
        competitionId: read(form, "competition_id") || null,
        teamIds: selected(form, "team_ids"),
        playerIds: selected(form, "player_ids"),
        category: read(form, "category"),
      },
    };
  };

  async function call(payload: object, label: string) {
    setBusy(label);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/admin/news-ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const d = await res.json().catch(() => ({ ok: false, error: "The AI assistant did not answer. Try again." }));
      if (d.ok || LOGGED.has(d.code)) setUsedToday((n) => n + 1);
      if (!res.ok || !d.ok) {
        setError(d.error ?? "The AI assistant failed. You can still write the story manually.");
        return null;
      }
      return d;
    } catch {
      setError("No connection to the server. Check your internet and try again.");
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function generate(type: ArticleType, length: ArticleLength) {
    const { form, base } = context();
    const hasText = read(form, "title") || read(form, "body");
    if (hasText && !window.confirm("Replace the headline, summary, story and SEO fields with a new AI draft? You can undo this.")) return;
    const d = await call({ ...base, action: "generate", type, length, photos: photos.slice(0, NEWS_AI_MAX_PHOTOS).map((p) => p.path) }, "Writing the draft…");
    if (!d) return;
    const draft = d.draft as AiDraft;
    setResult({ draft, mock: Boolean(d.mock) });
    if (draft.needsInfo) {
      setInfo("The AI needs more details before it can write this story. Answer the questions below in the notes, then generate again.");
      return;
    }
    const f = formOf(root.current);
    const names: FieldName[] = ["title", "summary", "body", "category", "seo_title", "seo_description", "slug", "match_id", "competition_id"];
    setUndo({ label: "AI draft", values: Object.fromEntries(names.map((n) => [n, read(f, n)])), teams: selected(f, "team_ids"), photos });
    write(f, "title", draft.headline);
    write(f, "summary", draft.summary);
    write(f, "body", draft.body);
    write(f, "category", draft.category);
    write(f, "seo_title", draft.seoTitle);
    write(f, "seo_description", draft.metaDescription);
    // Never change the web address of an existing story (keeps old links working).
    if (!read(f, "slug") && !read(f, "id")) write(f, "slug", draft.slug);
    if (!read(f, "match_id") && draft.suggested.matchId) write(f, "match_id", draft.suggested.matchId);
    if (!read(f, "competition_id") && draft.suggested.competitionId) write(f, "competition_id", draft.suggested.competitionId);
    if (draft.suggested.teamIds.length) setSelected(f, "team_ids", [...new Set([...selected(f, "team_ids"), ...draft.suggested.teamIds])].slice(0, 10));
    // Photo text: fill only what the editor has not written yet.
    setPhotos((ps) =>
      ps.map((p, i) => {
        const s = draft.photos[i];
        if (!s || i >= NEWS_AI_MAX_PHOTOS) return p;
        return { ...p, alt: p.alt || s.alt, ...(p.caption || !s.caption ? {} : { caption: s.caption }) };
      }),
    );
    const backup = d.model && d.model !== status.model ? ` Written by the backup model ${d.model} because ${status.model} was busy.` : "";
    setInfo(d.mock ? "Mock draft added (test stand-in, not Gemini). Replace it before publishing." : `Draft added to the form below. Read it carefully, fix anything wrong, then save or publish.${d.photosKept ? " Your photos were not sent to Google, so describe each one yourself." : ""}${backup}`);
  }

  async function transform(field: TransformField, op: TransformOp) {
    const { form, base } = context();
    const current = { title: read(form, "title"), summary: read(form, "summary"), body: read(form, "body") };
    const d = await call({ ...base, action: "transform", field, op, current }, `${OP_LABEL[op]}…`);
    if (!d) return;
    const f = formOf(root.current);
    setUndo({ label: `${OP_LABEL[op]} (${FIELD_LABEL[field].toLowerCase()})`, values: { [field]: read(f, field) } });
    write(f, field, d.text);
    setInfo(`${FIELD_LABEL[field]} updated${d.mock ? " (mock)" : ""}. Check it before publishing.`);
  }

  /** Player spotlight: built from the public record (ordinary code), or by Gemini when the server is marked as paid. */
  async function spotlight(playerId: string) {
    const f = formOf(root.current);
    if ((read(f, "title") || read(f, "body")) && !window.confirm("Replace the headline, summary and story with this spotlight? You can undo this.")) return;
    setBusy("Preparing the spotlight…");
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/admin/ai-content", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ task: "spotlight", ai: true, playerId, notes }) });
      const d = await res.json().catch(() => null);
      if (d?.ai || LOGGED.has(d?.code)) setUsedToday((n) => n + 1);
      if (!d?.ok) return setError(d?.error ?? "The spotlight could not be prepared. Try again.");
      const names: FieldName[] = ["title", "summary", "body", "category", "seo_title", "seo_description"];
      setUndo({ label: "spotlight", values: Object.fromEntries(names.map((n) => [n, read(f, n)])), teams: selected(f, "team_ids"), players: selected(f, "player_ids") });
      write(f, "title", d.draft.title);
      write(f, "summary", d.draft.summary);
      write(f, "body", d.draft.body);
      write(f, "category", "PLAYER_SPOTLIGHT");
      write(f, "seo_title", d.draft.title.slice(0, 70));
      write(f, "seo_description", d.draft.summary.slice(0, 160));
      setSelected(f, "player_ids", [...new Set([...selected(f, "player_ids"), playerId])].slice(0, 20));
      setSelected(f, "team_ids", [...new Set([...selected(f, "team_ids"), ...(d.teamIds as string[])])].slice(0, 10));
      const gaps = [...(d.missing as string[]), ...(d.check as string[])];
      setInfo(`${d.ai ? "Spotlight written by Gemini" : "Spotlight built from the player's public record, without AI"}. Read it before publishing.${gaps.length ? ` Note: ${gaps.join(" ")}` : ""}`);
    } catch {
      setError("No connection to the server. Check your internet and try again.");
    } finally {
      setBusy(null);
    }
  }

  function undoLast() {
    if (!undo) return;
    const f = formOf(root.current);
    for (const [k, v] of Object.entries(undo.values)) write(f, k, v ?? "");
    if (undo.teams) setSelected(f, "team_ids", undo.teams);
    if (undo.players) setSelected(f, "player_ids", undo.players);
    if (undo.photos) setPhotos(undo.photos);
    setInfo(`Undone: ${undo.label}.`);
    setUndo(null);
  }

  return (
    <AiContext.Provider value={{ status, busy, usedToday, notes, setNotes, error, transform, generate, spotlight, result, info, undo, undoLast, root }}>
      <div ref={root} className="contents">
        {children}
      </div>
    </AiContext.Provider>
  );
}

/** Failures the server still counts in the usage log. */
const LOGGED = new Set(["QUOTA", "TIMEOUT", "BLOCKED", "BAD_OUTPUT", "AUTH", "UNAVAILABLE", "MODEL", "ERROR"]);
const OP_LABEL: Record<TransformOp, string> = { regenerate: "Regenerate", rewrite: "Rewrite", improve: "Improve", shorten: "Shorten", expand: "Expand" };
const FIELD_LABEL: Record<TransformField, string> = { title: "Headline", summary: "Summary", body: "Story" };

/* ------------------------------- panel ------------------------------- */

/**
 * "Write with AI": photos above, then one box — what happened, which match,
 * one button. Article type and length are optional (folded away).
 */
export function NewsAssistantPanel({ matchField, players = [], playerId = "" }: { matchField?: ReactNode; players?: { id: string; label: string }[]; playerId?: string }) {
  const { status, busy, usedToday, notes, setNotes, error, generate, spotlight, result, info, undo, undoLast, root } = useAi();
  const [photos] = useNewsPhotos();
  const [type, setType] = useState<ArticleType>("AUTO");
  const [length, setLength] = useState<ArticleLength>("standard");
  const [star, setStar] = useState(players.some((p) => p.id === playerId) ? playerId : "");
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const openPreview = () => {
    const f = formOf(root.current);
    setPreview({
      title: read(f, "title"),
      summary: read(f, "summary"),
      paragraphs: read(f, "body").replace(/\r\n/g, "\n").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
    });
  };
  const off = status.mode === "off";
  const draft = result?.draft;
  const writing = busy === "Writing the draft…";

  return (
    <section aria-labelledby="ai-newsroom" className="rounded-xl border-2 border-brand-700/25 bg-brand-50/50 p-3 sm:p-4">
      <div className="flex items-center gap-2">
        <h2 id="ai-newsroom" className="font-display text-xl font-extrabold uppercase">✦ Write with AI</h2>
        {status.mode === "mock" && <span className="rounded bg-ink px-1.5 py-0.5 text-[10px] font-bold text-white">TEST MODE</span>}
        {!off && <span className="ml-auto text-xs font-semibold text-ink-muted">{usedToday}/{status.adminDailyLimit} today</span>}
      </div>

      {off ? (
        <p className="mt-2 text-sm text-ink-muted">The AI isn&apos;t set up on the server yet. Write the story yourself below.</p>
      ) : (
        <div className="mt-3 grid gap-3">
          <div>
            <label htmlFor="ai-notes" className="mb-1 block text-sm font-bold">What happened?</label>
            <textarea
              id="ai-notes"
              rows={3}
              value={notes}
              maxLength={NEWS_AI_NOTES_MAX}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Galacticos beat Telu FC 2–0 at the Sports Complex. Kehinde Jegede scored twice."
              className={`${inputCls} h-auto py-2 text-base`}
              aria-describedby="ai-notes-hint"
            />
            <p id="ai-notes-hint" className="mt-1 text-xs text-ink-muted">
              A sentence or two is enough. The AI only uses names, scores and quotes you write here or that are in the match record.
            </p>
          </div>
          {matchField}
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold text-brand-700">More options (story type, length)</summary>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ai-type" className="mb-1 block text-sm font-bold">Story type</label>
                <select id="ai-type" value={type} onChange={(e) => setType(e.target.value as ArticleType)} className={selectCls}>
                  {Object.entries(ARTICLE_TYPES).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              </div>
              <fieldset>
                <legend className="mb-1 block text-sm font-bold">Length</legend>
                <div className="grid grid-cols-3 overflow-hidden rounded-lg border border-line-strong">
                  {(Object.keys(LENGTHS) as ArticleLength[]).map((k) => (
                    <label key={k} className={`flex h-11 cursor-pointer items-center justify-center text-sm font-bold ${length === k ? "bg-ink text-white" : "bg-surface"}`}>
                      <input type="radio" name="ai-length" value={k} checked={length === k} onChange={() => setLength(k)} className="sr-only" />
                      {LENGTHS[k].label}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </details>
          <button type="button" onClick={() => void generate(type, length)} disabled={busy !== null} className={`${btn.primary} h-12 w-full text-base`}>
            {writing ? (
              <>
                <Spinner /> Writing… (up to two minutes)
              </>
            ) : (
              `✦ Write the story${photos.length && status.paid ? ` from ${Math.min(photos.length, NEWS_AI_MAX_PHOTOS)} photo${photos.length === 1 ? "" : "s"}` : ""}`
            )}
          </button>
        </div>
      )}

      {players.length > 0 && (
        <details className="mt-3 text-sm" open={Boolean(playerId)}>
          <summary className="cursor-pointer font-semibold text-brand-700">Player spotlight</summary>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1 basis-56">
              <label htmlFor="ai-star" className="mb-1 block text-sm font-bold">Player</label>
              <select id="ai-star" value={star} onChange={(e) => setStar(e.target.value)} className={selectCls}>
                <option value="">Choose a player</option>
                {players.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>
            <button type="button" className={btn.secondary} disabled={!star || busy !== null} onClick={() => void spotlight(star)}>
              Prepare spotlight
            </button>
          </div>
          <p className="mt-1 text-xs text-ink-muted">Uses the public profile: team, position, number, appearances, goals and assists. Anything in “What happened?” is added as your note.</p>
        </details>
      )}

      <div aria-live="polite" className="mt-3 grid gap-2 empty:hidden">
        {busy && !writing && (
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Spinner /> {busy}
          </p>
        )}
        {error && <p role="alert" className="rounded-lg border border-loss/40 bg-live-soft px-3 py-2 text-sm font-semibold text-loss">{error}</p>}
        {info && <p className="rounded-lg border border-win/40 bg-win/10 px-3 py-2 text-sm font-semibold">{info}</p>}
        {draft?.needsInfo && draft.questions.length > 0 && (
          <div className="rounded-lg border border-accent-300 bg-accent-100 px-3 py-2 text-sm">
            <p className="font-bold">Add this to “What happened?”, then press Write again:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {draft.questions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </div>
        )}
        {draft && !draft.needsInfo && draft.toConfirm.length > 0 && (
          <div className="rounded-lg border border-accent-300 bg-accent-100/60 px-3 py-2 text-sm">
            <p className="font-bold">Check before publishing</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {draft.toConfirm.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        )}
        {(undo || draft) && (
          <div className="flex flex-wrap gap-2">
            {undo && (
              <button type="button" onClick={undoLast} disabled={busy !== null} className={btn.small}>
                ↶ Undo {undo.label}
              </button>
            )}
            <button type="button" onClick={openPreview} className={btn.small}>
              Preview
            </button>
          </div>
        )}
      </div>

      {!off && (
        <details className="mt-3 text-xs text-ink-muted">
          <summary className="cursor-pointer">What is sent to Google Gemini?</summary>
          <p className="mt-1">
            {status.paid ? (
              <>Up to {NEWS_AI_MAX_PHOTOS} of this story&apos;s photos, your notes, the current story text (for rewrites) and public facts from the linked match, with players&apos; names.</>
            ) : (
              <>
                Your notes, the current story text (for rewrites) and public facts from the linked match. Photos stay here. Registered players&apos; names, phone numbers and emails are
                replaced first and put back in the answer. Other people&apos;s names are not recognised, so leave private details out. Interviews, injuries and other stories about one
                person are not sent.
              </>
            )}{" "}
            Never matric numbers. The AI never publishes: you review and press Publish.
          </p>
        </details>
      )}
      {preview && <QuickPreview data={preview} onClose={() => setPreview(null)} />}
    </section>
  );
}

/** Small AI buttons under one form field (headline, summary or story). */
export function AiFieldTools({ field }: { field: TransformField }) {
  const { status, busy, transform } = useAi();
  if (status.mode === "off") return null;
  const ops: TransformOp[] = field === "title" ? ["improve"] : field === "summary" ? ["regenerate"] : ["rewrite", "shorten", "expand"];
  const label = (op: TransformOp) => (field === "title" ? "Better headline" : field === "summary" ? "Write summary" : OP_LABEL[op]);
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5" role="group" aria-label={`AI tools for the ${FIELD_LABEL[field].toLowerCase()}`}>
      {ops.map((op) => (
        <button key={op} type="button" disabled={busy !== null} onClick={() => void transform(field, op)} className="inline-flex h-8 items-center rounded-full border border-brand-700/30 bg-brand-50 px-3 text-xs font-bold text-brand-700 hover:bg-brand-100 disabled:opacity-50">
          ✦ {label(op)}
        </button>
      ))}
    </div>
  );
}

type PreviewData = { title: string; summary: string; paragraphs: string[] };

function QuickPreview({ data: { title, summary, paragraphs }, onClose }: { data: PreviewData; onClose: () => void }) {
  const [photos] = useNewsPhotos();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} onClose={onClose} aria-label="Story preview" className="m-auto max-h-[92dvh] w-[min(42rem,94vw)] rounded-xl bg-canvas p-0 backdrop:bg-black/60">
      <div className="sticky top-0 flex items-center justify-between border-b border-line bg-surface px-4 py-2">
        <p className="text-sm font-bold">Preview (not published)</p>
        <button type="button" onClick={() => ref.current?.close()} className={btn.small}>Close</button>
      </div>
      <article className="p-4">
        {photos[0] && (
          <div className="relative mb-4 aspect-[16/9] overflow-hidden rounded-lg bg-subtle">
            <Image src={newsImageUrl(photos[0].path)} alt={photos[0].alt} fill sizes="640px" className="object-cover" />
          </div>
        )}
        <h1 className="font-display text-3xl leading-tight font-extrabold">{title || "(No headline yet)"}</h1>
        {summary && <p className="mt-2 text-lg text-ink-muted">{summary}</p>}
        <div className="mt-4 space-y-4 text-[17px] leading-[1.75]">
          {paragraphs.length ? paragraphs.map((p, i) => <p key={i}>{p}</p>) : <p className="text-ink-muted">(No story text yet)</p>}
        </div>
      </article>
    </dialog>
  );
}

function Spinner() {
  return <span aria-hidden="true" className="inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />;
}
