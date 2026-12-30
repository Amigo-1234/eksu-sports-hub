"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { saveAnnouncementCard } from "@/lib/admin/actions/announcements";
import { ACCENTS, CARD_FORMATS, LIMITS, type AnnouncementContent, type CardAccent, type CardFormatId } from "@/lib/announcements";
import { btn, inputCls } from "../ui";
import { AnnouncementHelper } from "./AnnouncementHelper";
import { AnnouncementCard, type CardHandle } from "./AnnouncementCard";

type Key = keyof typeof LIMITS;

const FIELDS: { title: string; items: { key: Key; label: string; hint?: string; rows?: number; placeholder?: string }[] }[] = [
  {
    title: "Heading",
    items: [
      { key: "kicker", label: "Label above the title", placeholder: "Official announcement" },
      { key: "title", label: "Title", placeholder: "e.g. VC Cup screening exercise" },
      { key: "subtitle", label: "Subtitle / intro", rows: 2, placeholder: "One line that sums it up (optional)" },
    ],
  },
  {
    title: "Message",
    items: [
      { key: "body", label: "Main message", rows: 7, hint: "Leave an empty line between paragraphs." },
      { key: "bullets", label: "Bullet points", rows: 4, hint: "One point per line (optional)." },
    ],
  },
  {
    title: "Event details (optional)",
    items: [
      { key: "date", label: "Date", placeholder: "Saturday, 10 January 2027" },
      { key: "time", label: "Time", placeholder: "4:00 PM" },
      { key: "venue", label: "Venue", placeholder: "EKSU Sports Complex" },
      { key: "cta", label: "Call to action", placeholder: "Register at eksusportshub.com.ng" },
    ],
  },
  {
    title: "Sign-off",
    items: [
      { key: "issuedBy", label: "Issued by", placeholder: "EKSU Sports Hub" },
      { key: "issuedRole", label: "Role / office", placeholder: "Management" },
      { key: "contact", label: "Contact line", placeholder: "Enquiries: 0705 151 6542" },
      { key: "footer", label: "Footer note", placeholder: "Official communication" },
    ],
  },
];

function fileName(title: string, format: CardFormatId) {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "announcement";
  return `${slug}-${format}.png`;
}

async function toPngData(node: HTMLElement, format: CardFormatId) {
  const { toPng } = await import("html-to-image");
  const { width, height } = CARD_FORMATS[format];
  const opts = { width, height, pixelRatio: 2, cacheBust: true, backgroundColor: "#ffffff" };
  // The first pass warms up font and image inlining (Safari otherwise drops them on the first draw).
  await toPng(node, opts).catch(() => null);
  return toPng(node, opts);
}

/** Wait until the browser has painted (so an off-screen card exists and has fitted its text). */
const nextPaint = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

export function AnnouncementEditor({ id, initial }: { id: string; initial: AnnouncementContent }) {
  const [c, setC] = useState<AnnouncementContent>(initial);
  const [saved, setSaved] = useState<AnnouncementContent>(initial);
  const [format, setFormat] = useState<CardFormatId>("portrait");
  const [overflow, setOverflow] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<null | "png" | "print">(null);
  const [offscreen, setOffscreen] = useState<CardFormatId | null>(null);
  const [saving, startSave] = useTransition();
  const preview = useRef<CardHandle>(null);
  const hidden = useRef<CardHandle>(null);
  const dirty = JSON.stringify(c) !== JSON.stringify(saved);

  const set = (key: Key | "accent", value: string) => setC((prev) => ({ ...prev, [key]: value }));

  const save = useCallback(() => {
    const snapshot = c;
    startSave(async () => {
      const res = await saveAnnouncementCard(id, snapshot);
      if (res?.ok) {
        setSaved(snapshot);
        setStatus({ ok: true, text: "Draft saved." });
      } else setStatus({ ok: false, text: res?.error ?? "Could not save. Try again." });
    });
  }, [c, id]);

  // Ctrl/Cmd+S saves; leaving with unsaved changes asks first.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
    };
    const onLeave = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [save, dirty]);

  /** PNG of any format: the visible preview when it matches, else a hidden full-size copy. */
  async function render(target: CardFormatId) {
    if (target === format && preview.current?.node) return toPngData(preview.current.node, target);
    setOffscreen(target);
    await nextPaint();
    try {
      const node = hidden.current?.node;
      if (!node) throw new Error("Card not ready");
      return await toPngData(node, target);
    } finally {
      setOffscreen(null);
    }
  }

  async function download() {
    setBusy("png");
    setStatus(null);
    try {
      const data = await render(format);
      const link = document.createElement("a");
      link.download = fileName(c.title, format);
      link.href = data;
      link.click();
    } catch {
      setStatus({ ok: false, text: "Could not create the image. Try again, or use a different browser." });
    } finally {
      setBusy(null);
    }
  }

  async function print() {
    setBusy("print");
    setStatus(null);
    try {
      const data = await render("a4");
      const frame = document.createElement("iframe");
      frame.setAttribute("aria-hidden", "true");
      frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
      document.body.appendChild(frame);
      const doc = frame.contentDocument!;
      doc.open();
      doc.write(
        `<!doctype html><html><head><title>${fileName(c.title, "a4").replace(/[<>&"]/g, "")}</title><style>@page{size:A4 portrait;margin:0}html,body{margin:0;padding:0}img{display:block;width:210mm;height:297mm}</style></head><body><img alt="" src="${data}"></body></html>`,
      );
      doc.close();
      const img = doc.querySelector("img")!;
      await (img.complete ? Promise.resolve() : new Promise((r) => (img.onload = r)));
      frame.contentWindow!.focus();
      frame.contentWindow!.print();
      setTimeout(() => frame.remove(), 60_000);
    } catch {
      setStatus({ ok: false, text: "Could not prepare the print copy. Download the A4 PNG and print that instead." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start">
      {/* Preview (first on phones, right-hand column on desktop) */}
      <section className="min-w-0 lg:sticky lg:top-4 lg:order-2" aria-label="Preview">
        <div className="rounded-2xl border border-line bg-subtle p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Card size">
            {(Object.keys(CARD_FORMATS) as CardFormatId[]).map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={format === f}
                onClick={() => setFormat(f)}
                className={`h-9 rounded-lg px-3 text-[13px] font-bold ring-1 transition ${format === f ? "bg-brand-700 text-white ring-brand-700" : "bg-surface text-ink ring-line-strong hover:bg-subtle"}`}
              >
                {CARD_FORMATS[f].label}
              </button>
            ))}
            <span className="text-xs text-ink-muted">{CARD_FORMATS[format].hint}</span>
          </div>
          <Scaled format={format}>
            <AnnouncementCard ref={preview} content={c} format={format} onOverflow={setOverflow} />
          </Scaled>
          {overflow && (
            <p role="status" className="mt-3 rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-sm font-semibold text-warn">
              The text does not fit this size. Shorten the message or bullets, or switch to A4.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={btn.primary} onClick={download} disabled={!!busy}>
              {busy === "png" ? "Creating image…" : "Download PNG"}
            </button>
            <button type="button" className={btn.secondary} onClick={print} disabled={!!busy}>
              {busy === "print" ? "Preparing…" : "Print (A4)"}
            </button>
          </div>
        </div>
      </section>

      {/* Form */}
      <section className="min-w-0 space-y-5 lg:order-1" aria-label="Card content">
        <AnnouncementHelper content={c} onChange={setC} />
        {FIELDS.map((group) => (
          <fieldset key={group.title} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <legend className="px-1 text-[13px] font-extrabold tracking-wide text-ink-muted uppercase">{group.title}</legend>
            <div className={`grid gap-4 ${group.title.startsWith("Event") || group.title === "Sign-off" ? "sm:grid-cols-2" : ""}`}>
              {group.items.map((f) => (
                <Field key={f.key} id={`ac-${f.key}`} label={f.label} hint={f.hint} count={`${c[f.key].length}/${LIMITS[f.key]}`}>
                  {f.rows ? (
                    <textarea
                      id={`ac-${f.key}`}
                      rows={f.rows}
                      maxLength={LIMITS[f.key]}
                      value={c[f.key]}
                      placeholder={f.placeholder}
                      onChange={(e) => set(f.key, e.target.value)}
                      className={`${inputCls} h-auto py-2.5 leading-relaxed`}
                    />
                  ) : (
                    <input id={`ac-${f.key}`} maxLength={LIMITS[f.key]} value={c[f.key]} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} className={inputCls} />
                  )}
                </Field>
              ))}
            </div>
          </fieldset>
        ))}

        <fieldset className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <legend className="px-1 text-[13px] font-extrabold tracking-wide text-ink-muted uppercase">Colour</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Accent colour">
            {(Object.keys(ACCENTS) as CardAccent[]).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={c.accent === k}
                onClick={() => set("accent", k)}
                className={`inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold ring-1 transition ${c.accent === k ? "bg-subtle ring-2 ring-ink" : "bg-surface ring-line-strong hover:bg-subtle"}`}
              >
                <span className="size-5 rounded-full" style={{ background: ACCENTS[k].main }} />
                {ACCENTS[k].label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface/95 px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur">
          <button type="button" className={btn.primary} onClick={save} disabled={saving || !dirty}>
            {saving ? "Saving…" : dirty ? "Save draft" : "Saved"}
          </button>
          <span aria-live="polite" className={`text-sm font-semibold ${status && !status.ok ? "text-loss" : dirty ? "text-warn" : "text-ink-muted"}`}>
            {status && !status.ok ? status.text : dirty ? "Unsaved changes" : (status?.text ?? "All changes saved")}
          </span>
        </div>
      </section>

      {/* Hidden full-size copy used to export a format other than the one on screen */}
      {offscreen && (
        <div aria-hidden style={{ position: "fixed", left: -20000, top: 0, pointerEvents: "none" }}>
          <AnnouncementCard ref={hidden} content={c} format={offscreen} />
        </div>
      )}
    </div>
  );
}

function Field({ id, label, hint, count, children }: { id: string; label: string; hint?: string; count: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-bold">
          {label}
        </label>
        <span className="text-[11px] text-ink-faint tabular-nums">{count}</span>
      </div>
      {children}
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

/** Shows the full-size card scaled down to fit the column (and the screen height on desktop). */
function Scaled({ format, children }: { format: CardFormatId; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState({ w: 360, h: 640 });
  const { width: W, height: H } = CARD_FORMATS[format];

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const desktop = window.matchMedia("(min-width: 1024px)").matches;
      setAvail({ w: el.clientWidth, h: desktop ? window.innerHeight - 190 : Infinity });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const scale = Math.min(avail.w / W, avail.h / H, 1);
  return (
    <div ref={box} className="w-full">
      <div className="mx-auto overflow-hidden rounded-md shadow-[0_8px_30px_rgba(0,0,0,0.12)] ring-1 ring-black/5" style={{ width: W * scale, height: H * scale }}>
        <div style={{ width: W, height: H, transform: `scale(${scale})`, transformOrigin: "top left" }}>{children}</div>
      </div>
    </div>
  );
}
