"use client";

/* eslint-disable @next/next/no-img-element -- the finished PNG is a local blob */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { freshGraphicMatch } from "@/lib/admin/actions/graphics";
import {
  availableTemplates, checkSubtitle, defaultOptions, graphicFileName, graphicNotes, graphicScorers, recordKey, SIZES, SUBTITLE_MAX, TEMPLATES, THEMES,
  type GraphicMatch, type GraphicOptions, type SizeId, type TemplateId, type ThemeId,
} from "@/lib/graphics/match-graphic";
import { btn, inputCls } from "../ui";
import { LOGO, MatchGraphic } from "./MatchGraphic";

/*
 * Makes a picture of one match. The admin chooses the design; the teams, score,
 * scorers, date and ground are read from the record and cannot be typed. The
 * record is read again before every export, and the PNG is drawn in the
 * browser at its exact size, so the server does no image work.
 */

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

function Choices<T extends string>({ legend, value, options, onChange }: { legend: string; value: T; options: { id: T; label: string; dot?: string }[]; onChange: (v: T) => void }) {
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
    </fieldset>
  );
}

export function GraphicEditor({ initial, refresh = freshGraphicMatch }: { initial: GraphicMatch; refresh?: typeof freshGraphicMatch }) {
  const [match, setMatch] = useState(initial);
  const { templates, why } = availableTemplates(match.facts);
  const [o, setO] = useState<GraphicOptions>(() => defaultOptions(templates[0] ?? "matchday"));
  const [subtitle, setSubtitle] = useState("");
  const [double, setDouble] = useState(false);
  const [crests, setCrests] = useState<Record<string, string> | null>(null);
  const [lost, setLost] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [made, setMade] = useState<{ url: string; file: File; width: number; height: number } | null>(null);
  const [avail, setAvail] = useState({ w: 340, h: 700 });
  const box = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  // Crests are loaded once and kept inside the picture, so the export never misses one.
  useEffect(() => {
    let live = true;
    const teams = [match.home, match.away];
    const wanted = [...new Set([LOGO, ...teams.flatMap((t) => t.crest ?? [])])];
    void Promise.all(wanted.map(async (src) => [src, await toDataUrl(src).catch(() => "")] as const)).then((all) => {
      if (!live) return;
      setCrests(Object.fromEntries(all.filter(([, d]) => d)));
      setLost(teams.filter((t) => t.crest && !all.find(([s]) => s === t.crest)?.[1]).map((t) => t.name));
    });
    return () => {
      live = false;
    };
  }, [match.home, match.away]);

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

  if (!templates.length) {
    return (
      <div className="rounded-xl border border-line bg-subtle p-4">
        <p className="font-semibold">No graphic can be made now.</p>
        <p className="mt-1 text-sm text-ink-muted">{why}</p>
        <Link href={`/admin/matches/${match.id}`} className={`${btn.secondary} mt-3`}>
          Open the match
        </Link>
      </div>
    );
  }

  const template = templates.includes(o.template) ? o.template : templates[0];
  const checked = checkSubtitle(subtitle);
  const options: GraphicOptions = { ...o, template, heading: template === o.template ? o.heading : TEMPLATES[template].heading, subtitle: checked.error ? "" : checked.text };
  const size = SIZES[o.size];
  const scale = Math.min(avail.w / size.width, avail.h / size.height, 1);
  const set = (patch: Partial<GraphicOptions>) => {
    setO((prev) => ({ ...prev, ...patch }));
    setError("");
  };
  const scorers = graphicScorers(match.facts);
  const f = match.facts;
  const details: { key: "showCompetition" | "showDate" | "showVenue" | "showScorers"; label: string; has: boolean }[] = [
    { key: "showCompetition", label: "Competition", has: true },
    { key: "showDate", label: f.status === "SCHEDULED" ? "Date and kick-off" : "Date", has: true },
    { key: "showVenue", label: "Venue", has: Boolean(f.venue) },
    ...(template === "fulltime" || template === "premium" ? [{ key: "showScorers" as const, label: "Scorers", has: scorers.home.length + scorers.away.length > 0 }] : []),
  ];

  async function create() {
    setBusy(true);
    setError("");
    try {
      const fresh = await refresh(match.id);
      if (!fresh.ok) return setError(fresh.error);
      if (recordKey(fresh.match) !== recordKey(match)) {
        setMatch(fresh.match);
        return setError("The match record has changed. The preview is updated: check it, then create the image again.");
      }
      const node = card.current;
      if (!node) return;
      const { toBlob } = await import("html-to-image");
      const ratio = double ? 2 : 1;
      const opts = { width: size.width, height: size.height, pixelRatio: ratio };
      // The first pass warms up the fonts and crests (Safari otherwise drops them on the first draw).
      await toBlob(node, opts).catch(() => null);
      const blob = await toBlob(node, opts);
      if (!blob) throw new Error("empty");
      const file = new File([blob], graphicFileName(match, options, ratio), { type: "image/png" });
      setMade({ url: URL.createObjectURL(blob), file, width: size.width * ratio, height: size.height * ratio });
      dialog.current?.showModal();
    } catch {
      setError("The image could not be created. Try again, or use a different browser.");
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

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
      <section aria-label="Preview" className="min-w-0 lg:sticky lg:top-4 lg:order-2">
        <div ref={box}>
          <div
            role="img"
            aria-label={`${TEMPLATES[template].label} graphic: ${f.home} v ${f.away}`}
            className="mx-auto overflow-hidden rounded-lg shadow-[0_8px_30px_rgba(0,0,0,0.18)] ring-1 ring-black/10"
            style={{ width: size.width * scale, height: size.height * scale }}
          >
            <div style={{ width: size.width, height: size.height, transform: `scale(${scale})`, transformOrigin: "top left" }}>
              {crests && <MatchGraphic ref={card} match={match} options={options} crests={crests} />}
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
          <button type="button" className={btn.primary} disabled={busy || !crests || Boolean(checked.error)} onClick={() => void create()}>
            {busy ? "Creating image…" : "Create image"}
          </button>
        </div>
        <p aria-live="polite" className="mt-2 text-center text-sm font-semibold text-loss empty:hidden">
          {error}
        </p>
      </section>

      <section aria-label="Design" className="min-w-0 space-y-5 lg:order-1">
        <div>
          <Choices<TemplateId>
            legend="Design"
            value={template}
            options={templates.map((id) => ({ id, label: TEMPLATES[id].label }))}
            onChange={(id) => set({ template: id, heading: TEMPLATES[id].heading })}
          />
          <p className="mt-1.5 text-xs text-ink-muted">{TEMPLATES[template].hint}</p>
        </div>
        <div>
          <Choices<SizeId> legend="Size" value={o.size} options={(Object.keys(SIZES) as SizeId[]).map((id) => ({ id, label: SIZES[id].label }))} onChange={(id) => set({ size: id })} />
          <p className="mt-1.5 text-xs text-ink-muted">
            {size.hint} · {size.width} × {size.height}
          </p>
        </div>
        <Choices<ThemeId> legend="Colour" value={o.theme} options={(Object.keys(THEMES) as ThemeId[]).map((id) => ({ id, label: THEMES[id].label, dot: THEMES[id].base }))} onChange={(id) => set({ theme: id })} />
        {TEMPLATES[template].headings.length > 0 && (
          <Choices legend="Heading" value={options.heading} options={[...TEMPLATES[template].headings.map((h) => ({ id: h as string, label: h })), { id: "", label: "None" }]} onChange={(heading) => set({ heading })} />
        )}
        <div>
          <label htmlFor="g-sub" className="mb-1.5 block text-sm font-bold">
            Subtitle <span className="font-normal text-ink-muted">(optional)</span>
          </label>
          <input id="g-sub" className={inputCls} maxLength={SUBTITLE_MAX} value={subtitle} placeholder="e.g. Come and support" aria-invalid={Boolean(checked.error)} aria-describedby="g-sub-note" onChange={(e) => setSubtitle(e.target.value)} />
          <p id="g-sub-note" className={`mt-1 text-xs ${checked.error ? "font-semibold text-loss" : "text-ink-muted"}`}>
            {checked.error ?? "No scores or times: those come from the match record."}
          </p>
        </div>
        <fieldset>
          <legend className="mb-1 text-sm font-bold">Show</legend>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {details.map((d) => (
              <label key={d.key} className={`flex min-h-11 items-center gap-3 text-sm ${d.has ? "" : "text-ink-faint"}`}>
                <input type="checkbox" className="size-5 shrink-0 accent-brand-700" checked={d.has && o[d.key]} disabled={!d.has} onChange={(e) => set({ [d.key]: e.target.checked })} />
                {d.label}
                {!d.has && " (not in the record)"}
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
            Teams, score, scorers, date and venue come from the official record and cannot be changed here.{" "}
            <Link href={`/admin/matches/${match.id}${f.status === "SCHEDULED" ? "#fixture" : "#events"}`} className="font-semibold text-brand-700 underline">
              Something wrong? Correct the match
            </Link>
          </p>
          {[...graphicNotes(match), ...lost.map((n) => ({ text: `The crest of ${n} could not be loaded, so a shield is shown.`, fix: null }))].map((n) => (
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
            <img src={made.url} alt={`${f.home} v ${f.away}`} className="mx-auto max-h-[60vh] w-auto rounded-lg" />
            <p className="mt-2 text-center text-xs text-ink-muted">
              PNG, {made.width} × {made.height}. Check every name and number before you share it.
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
