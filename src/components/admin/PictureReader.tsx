"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { READ_MAX_BYTES, type ReadKind } from "@/lib/ai/extract";
import { btn } from "./ui";

const MAX_SIDE = 1800;
type Box = { x: number; y: number; w: number; h: number };

/**
 * Pick a photo or screenshot and have it read by Gemini. The picture is shrunk
 * in the browser first, which also drops its hidden location data. The admin
 * covers private details (faces, matric or phone numbers): covered areas are
 * painted out before anything leaves the device, and the admin confirms it.
 */
export function PictureReader<T>({ kind, onRead, label }: { kind: ReadKind; onRead: (data: T & { mock: boolean }) => void; label: string }) {
  const squad = kind === "squad";
  const [clear, setClear] = useState(false);
  const [pdf, setPdf] = useState<File | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [draft, setDraft] = useState<Box | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !image) return;
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    c.width = Math.round(image.naturalWidth * scale);
    c.height = Math.round(image.naturalHeight * scale);
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(image, 0, 0, c.width, c.height);
    g.fillStyle = "#000";
    for (const b of draft ? [...boxes, draft] : boxes) g.fillRect(b.x * c.width, b.y * c.height, b.w * c.width, b.h * c.height);
  }, [image, boxes, draft]);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBoxes([]);
    setClear(false);
    if (file.type === "application/pdf") {
      if (squad) return setError("Use a photo or a screenshot of the list, so you can cover private details first.");
      return setPdf(file);
    }
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => (setImage(img), URL.revokeObjectURL(url));
    img.onerror = () => (URL.revokeObjectURL(url), setError("This picture could not be opened. Take a screenshot of it and use that."));
    img.src = url;
  }

  async function send(file: Blob) {
    if (file.size > READ_MAX_BYTES) return setError("That file is too large. Use one under 3 MB.");
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("kind", kind);
      body.set("file", file);
      body.set("clear", clear ? "1" : "0");
      const res = await fetch("/api/admin/ai-read", { method: "POST", body });
      const d = await res.json().catch(() => null);
      if (!res.ok || !d?.ok) throw new Error(d?.error ?? "The picture could not be read. Try again.");
      close();
      onRead(d);
    } catch (e) {
      setError(e instanceof TypeError ? "No connection. Check your internet and try again." : e instanceof Error ? e.message : "The picture could not be read.");
    } finally {
      setBusy(false);
    }
  }

  function close() {
    setImage(null);
    setPdf(null);
    setClear(false);
    setBoxes([]);
    if (input.current) input.current.value = "";
  }

  const start = useRef<{ x: number; y: number } | null>(null);
  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.min(1, Math.max(0, n));
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };
  const boxTo = (p: { x: number; y: number }): Box => {
    const s = start.current!;
    return { x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) };
  };

  return (
    <div>
      <input ref={input} type="file" accept={squad ? "image/*" : "image/*,application/pdf"} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => pick(e.target.files?.[0])} />
      {!image && !pdf && (
        <button type="button" className={btn.secondary} disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Reading…" : label}
        </button>
      )}
      {image && (
        <div className="rounded-xl border border-line bg-surface p-3">
          <p className="text-sm font-semibold">
            {squad ? "Cover matric numbers, phone numbers and anything else private: drag across them. Only names, shirt numbers and positions are needed." : "Cover faces, phone numbers and anything else private: drag across them. Only the fixtures are needed."}
          </p>
          <canvas
            ref={canvas}
            aria-label="Picture to read"
            className={`mt-2 max-h-[60vh] max-w-full rounded-lg border border-line cursor-crosshair touch-none`}
            onPointerDown={(e) => {
              if (busy) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              start.current = at(e);
            }}
            onPointerMove={(e) => start.current && setDraft(boxTo(at(e)))}
            onPointerUp={(e) => {
              if (!start.current) return;
              const b = boxTo(at(e));
              start.current = null;
              setDraft(null);
              if (b.w > 0.005 && b.h > 0.005) setBoxes((x) => [...x, b]);
            }}
            onPointerCancel={() => ((start.current = null), setDraft(null))}
          />
          <label className="mt-3 flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="size-5 shrink-0 accent-brand-700" checked={clear} onChange={(e) => setClear(e.target.checked)} />
            {squad ? "Everything private is covered." : "No faces, phone numbers or private details can be seen."}
          </label>
          <div className="mt-1 flex flex-wrap gap-2">
            <button type="button" className={btn.primary} disabled={busy || !clear} onClick={() => canvas.current?.toBlob((b) => (b ? send(b) : setError("This picture could not be prepared. Try another.")), "image/jpeg", 0.85)}>
              {busy ? "Reading…" : "Read this picture"}
            </button>
            {boxes.length > 0 && (
              <button type="button" className={btn.secondary} disabled={busy} onClick={() => setBoxes((x) => x.slice(0, -1))}>
                Undo last cover
              </button>
            )}
            <button type="button" className={btn.ghost} disabled={busy} onClick={close}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {pdf && (
        <div className="rounded-xl border border-line bg-surface p-3">
          <p className="text-sm font-semibold break-words">{pdf.name}</p>
          <p className="mt-1 text-sm text-ink-muted">A PDF cannot be covered here. If it shows anything private, use a screenshot instead.</p>
          <label className="mt-3 flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="size-5 shrink-0 accent-brand-700" checked={clear} onChange={(e) => setClear(e.target.checked)} />
            {squad ? "Everything private is covered." : "No faces, phone numbers or private details can be seen."}
          </label>
          <div className="mt-1 flex flex-wrap gap-2">
            <button type="button" className={btn.primary} disabled={busy || !clear} onClick={() => void send(pdf)}>{busy ? "Reading…" : "Read this PDF"}</button>
            <button type="button" className={btn.ghost} disabled={busy} onClick={close}>Cancel</button>
          </div>
        </div>
      )}
      <p aria-live="polite" className="mt-2 text-sm text-ink-muted empty:hidden">{busy ? "This usually takes under half a minute." : ""}</p>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-loss">{error}</p>}
    </div>
  );
}
