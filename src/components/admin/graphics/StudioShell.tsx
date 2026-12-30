"use client";

/* eslint-disable @next/next/no-img-element -- the finished PNG is a local blob */
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { checkSubtitle, SIZES, SUBTITLE_MAX, THEMES, type SizeId, type ThemeId } from "@/lib/graphics/match-graphic";
import { btn, inputCls } from "../ui";
import { LOGO, type Assets } from "./parts";

/*
 * The one graphics editor: preview, size, colour, subtitle, export, download and
 * sharing. Match, line-up, table and scorer graphics only bring their designs
 * and their own choices. Official facts are never typed here. The record is
 * read again before every export, and the PNG is drawn in the browser.
 */

export interface Base {
  size: SizeId;
  theme: ThemeId;
  subtitle: string;
}
export type Note = { text: string; fix: string | null };
export type Toggle = { label: string; has: boolean; on: boolean; set: (on: boolean) => void; missing?: string };
export type Refresh<T> = () => Promise<{ ok: true; record: T } | { ok: false; error: string }>;

const toDataUrl = async (src: string): Promise<string> => {
  const res = await fetch(src);
  if (!res.ok) throw new Error("missing");
  const blob = await res.blob();
  if (!blob.type.startsWith("image/")) throw new Error("not a picture");
  return new Promise((done, bad) => {
    const r = new FileReader();
    r.onload = () => done(r.result as string);
    r.onerror = bad;
    r.readAsDataURL(blob);
  });
};

const chip = (on: boolean) => `min-h-11 rounded-lg px-3 text-sm font-bold ring-1 transition ${on ? "bg-brand-700 text-white ring-brand-700" : "bg-surface text-ink ring-line-strong hover:bg-subtle"}`;

export function Choices<T extends string>({ legend, value, options, onChange, hint }: { legend: string; value: T; options: { id: T; label: string; dot?: string }[]; onChange: (v: T) => void; hint?: string }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-bold">{legend}</legend>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={legend}>
        {options.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={value === x.id} onClick={() => onChange(x.id)} className={`inline-flex items-center gap-2 ${chip(value === x.id)}`}>
            {x.dot && <span aria-hidden="true" className="size-4 rounded-full ring-1 ring-white/60" style={{ background: x.dot }} />}
            {x.label}
          </button>
        ))}
      </div>
      {hint && <p className="mt-1.5 text-xs text-ink-muted">{hint}</p>}
    </fieldset>
  );
}

export function Blocked({ title = "No graphic can be made now.", why, href, action }: { title?: string; why: string; href: string; action: string }) {
  return (
    <div className="rounded-xl border border-line bg-subtle p-4">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm text-ink-muted">{why}</p>
      <Link href={href} className={`${btn.secondary} mt-3`}>
        {action}
      </Link>
    </div>
  );
}

/** Draws the card. Asks for double size once; a device that cannot hold it gets the standard size. */
async function draw(node: HTMLElement, width: number, height: number, ratio: 1 | 2): Promise<{ blob: Blob; ratio: 1 | 2 }> {
  const { toBlob } = await import("html-to-image");
  const at = async (pixelRatio: 1 | 2) => {
    const opts = { width, height, pixelRatio, skipAutoScale: true };
    // The first pass warms up the fonts and crests (Safari otherwise drops them on the first draw).
    await toBlob(node, { ...opts, pixelRatio: 1 }).catch(() => null);
    const blob = await toBlob(node, opts);
    if (!blob) throw new Error("empty");
    // Read the size from the PNG itself: a phone short of memory can return a smaller or empty picture.
    const head = new DataView(await blob.slice(0, 24).arrayBuffer());
    if (head.byteLength < 24 || head.getUint32(16) !== width * pixelRatio || head.getUint32(20) !== height * pixelRatio) throw new Error("wrong size");
    return blob;
  };
  if (ratio === 2) {
    const blob = await at(2).catch(() => null);
    if (blob) return { blob, ratio: 2 };
  }
  return { blob: await at(1), ratio: 1 };
}

export function StudioShell<T>({
  label, assets, controls, toggles, notes, official, render, refresh, changed, onRecord, fileName, onSize, subtitleHint = "e.g. Come and support",
}: {
  /** Describes the picture for screen readers. */
  label: string;
  /** Crests in the picture, with the team each belongs to. */
  assets: { src: string; owner: string }[];
  controls: ReactNode;
  toggles: Toggle[];
  notes: Note[];
  /** What cannot be edited here, and where to correct it. */
  official: { text: string; href: string; action: string };
  render: (base: Base, assets: Assets) => ReactNode;
  refresh: Refresh<T>;
  changed: (fresh: T) => boolean;
  onRecord: (fresh: T) => void;
  fileName: (size: SizeId, scale: number) => string;
  /** For designs whose content depends on the size. */
  onSize?: (size: SizeId) => void;
  subtitleHint?: string;
}) {
  const [size, setSize] = useState<SizeId>("portrait");
  const [theme, setTheme] = useState<ThemeId>("navy");
  const [subtitle, setSubtitle] = useState("");
  const [double, setDouble] = useState(false);
  const [loaded, setLoaded] = useState<{ key: string; data: Assets; lost: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [made, setMade] = useState<{ url: string; file: File; width: number; height: number; smaller: boolean } | null>(null);
  const [avail, setAvail] = useState({ w: 340, h: 700 });
  const box = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  // Crests are loaded once and kept inside the picture, so the export never misses one.
  const key = JSON.stringify([...assets].sort((a, b) => a.src.localeCompare(b.src)));
  useEffect(() => {
    let live = true;
    const wanted = JSON.parse(key) as { src: string; owner: string }[];
    const unique = [...new Set([LOGO, ...wanted.map((a) => a.src)])];
    void Promise.all(unique.map(async (src) => [src, await toDataUrl(src).catch(() => "")] as const)).then((all) => {
      if (!live) return;
      const data = Object.fromEntries(all.filter(([, d]) => d));
      setLoaded({ key, data, lost: [...new Set(wanted.filter((a) => !data[a.src]).map((a) => a.owner))] });
    });
    return () => {
      live = false;
    };
  }, [key]);
  const ready = loaded?.key === key ? loaded : null;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setAvail({ w: el.clientWidth, h: Math.max(320, window.innerHeight * (window.matchMedia("(min-width: 1024px)").matches ? 0.72 : 0.62)) });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => () => void (made && URL.revokeObjectURL(made.url)), [made]);

  const checked = checkSubtitle(subtitle);
  const { width, height } = SIZES[size];
  const scale = Math.min(avail.w / width, avail.h / height, 1);

  async function create() {
    setBusy(true);
    setError("");
    try {
      const fresh = await refresh();
      if (!fresh.ok) return setError(fresh.error);
      if (changed(fresh.record)) {
        onRecord(fresh.record);
        return setError("The official record has changed. The preview is updated: check it, then create the image again.");
      }
      if (!card.current) return;
      const { blob, ratio } = await draw(card.current, width, height, double ? 2 : 1);
      const file = new File([blob], fileName(size, ratio), { type: "image/png" });
      setMade({ url: URL.createObjectURL(blob), file, width: width * ratio, height: height * ratio, smaller: double && ratio === 1 });
      dialog.current?.showModal();
    } catch {
      setError("The image could not be created. Close other tabs and try again, or use a different browser.");
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (!made) return;
    try {
      await navigator.share({ files: [made.file] });
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setError("Sharing did not work. Use Download instead.");
    }
  }
  const canShare = Boolean(made && typeof navigator !== "undefined" && navigator.canShare?.({ files: [made.file] }));
  const allNotes: Note[] = [...notes, ...(ready?.lost ?? []).map((n) => ({ text: `The crest of ${n} could not be loaded, so a shield is shown.`, fix: null }))];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
      <section aria-label="Preview" className="min-w-0 lg:sticky lg:top-4 lg:order-2">
        <div ref={box}>
          <div role="img" aria-label={label} className="mx-auto overflow-hidden rounded-lg shadow-[0_8px_30px_rgba(0,0,0,0.18)] ring-1 ring-black/10" style={{ width: width * scale, height: height * scale }}>
            <div style={{ width, height, transform: `scale(${scale})`, transformOrigin: "top left" }}>
              {ready && (
                <div ref={card} style={{ position: "relative", width, height, overflow: "hidden", textAlign: "left" }}>
                  {render({ size, theme, subtitle: checked.error ? "" : checked.text }, ready.data)}
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
          <button type="button" className={btn.primary} disabled={busy || !ready || Boolean(checked.error)} onClick={() => void create()}>
            {busy ? "Creating image…" : "Create image"}
          </button>
        </div>
        <p aria-live="polite" className="mt-2 text-center text-sm font-semibold text-loss empty:hidden">
          {error}
        </p>
      </section>

      <section aria-label="Design" className="min-w-0 space-y-5 lg:order-1">
        {controls}
        <Choices<SizeId> legend="Size" value={size} options={(Object.keys(SIZES) as SizeId[]).map((id) => ({ id, label: SIZES[id].label }))} onChange={(id) => { setSize(id); onSize?.(id); }} hint={`${SIZES[size].hint} · ${width} × ${height}`} />
        <Choices<ThemeId> legend="Colour" value={theme} options={(Object.keys(THEMES) as ThemeId[]).map((id) => ({ id, label: THEMES[id].label, dot: THEMES[id].base }))} onChange={setTheme} />
        <div>
          <label htmlFor="g-sub" className="mb-1.5 block text-sm font-bold">
            Subtitle <span className="font-normal text-ink-muted">(optional)</span>
          </label>
          <input id="g-sub" className={inputCls} maxLength={SUBTITLE_MAX} value={subtitle} placeholder={subtitleHint} aria-invalid={Boolean(checked.error)} aria-describedby="g-sub-note" onChange={(e) => setSubtitle(e.target.value)} />
          <p id="g-sub-note" className={`mt-1 text-xs ${checked.error ? "font-semibold text-loss" : "text-ink-muted"}`}>
            {checked.error ?? "No scores or times: those come from the official record."}
          </p>
        </div>
        <fieldset>
          <legend className="mb-1 text-sm font-bold">Show</legend>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {toggles.map((d) => (
              <label key={d.label} className={`flex min-h-11 items-center gap-3 text-sm ${d.has ? "" : "text-ink-faint"}`}>
                <input type="checkbox" className="size-5 shrink-0 accent-brand-700" checked={d.has && d.on} disabled={!d.has} onChange={(e) => d.set(e.target.checked)} />
                {d.label}
                {!d.has && ` (${d.missing ?? "not in the record"})`}
              </label>
            ))}
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" className="size-5 shrink-0 accent-brand-700" checked={double} onChange={(e) => setDouble(e.target.checked)} />
              Double size, for printing
            </label>
          </div>
        </fieldset>
        <div className="rounded-xl border border-line bg-subtle p-3 text-sm">
          <p>
            {official.text}{" "}
            <Link href={official.href} className="font-semibold text-brand-700 underline">
              {official.action}
            </Link>
          </p>
          {allNotes.map((n) => (
            <p key={n.text} className="mt-2 font-semibold text-warn">
              {n.text}{" "}
              {n.fix && (
                <Link href={n.fix} className="underline">
                  Fix it
                </Link>
              )}
            </p>
          ))}
        </div>
      </section>

      <dialog ref={dialog} aria-label="Finished image" className="m-auto w-[min(94vw,30rem)] rounded-2xl bg-surface p-4 text-ink backdrop:bg-black/60">
        {made && (
          <>
            <img src={made.url} alt={label} className="mx-auto max-h-[60vh] w-auto rounded-lg" />
            <p className="mt-2 text-center text-xs text-ink-muted">
              PNG, {made.width} × {made.height}. {made.smaller ? "This device could not make the double size, so this is the standard size. " : ""}Check every name and number before you share it.
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <a href={made.url} download={made.file.name} className={btn.primary}>
                Download
              </a>
              {canShare && (
                <button type="button" className={btn.secondary} onClick={() => void share()}>
                  Share or save to Photos
                </button>
              )}
              <button type="button" className={btn.ghost} onClick={() => dialog.current?.close()}>
                Close
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
