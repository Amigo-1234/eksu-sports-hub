"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MediaPhoto } from "@/lib/media/public";

/**
 * Photo grid with a full-screen viewer: keyboard (arrows, Esc), swipe on
 * phones, focus returns to the tapped photo. Thumbnails load lazily; the
 * full-size photo loads only in the viewer.
 */
export function Gallery({ photos, title }: { photos: MediaPhoto[]; title: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const touchX = useRef<number | null>(null);

  const go = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + photos.length) % photos.length)), [photos.length]);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open !== null && !el.open) el.showModal();
    if (open === null && el.open) el.close();
  }, [open]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, go]);

  const current = open === null ? null : photos[open];

  return (
    <>
      <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {photos.map((p, i) => (
          <li key={p.src} className={i === 0 && photos.length > 2 ? "col-span-2 row-span-2" : ""}>
            <button
              type="button"
              className="block size-full overflow-hidden rounded-lg bg-subtle focus-visible:ring-4 focus-visible:ring-brand-500/40"
              onClick={(e) => {
                opener.current = e.currentTarget;
                setOpen(i);
              }}
              aria-label={`Open photo ${i + 1} of ${photos.length}${p.caption ? `: ${p.caption}` : ""}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- storage CDN thumbnail */}
              <img src={i === 0 && photos.length > 2 ? p.src : p.thumb} alt={p.alt} width={p.width} height={p.height} loading={i < 3 ? "eager" : "lazy"} decoding="async" className="aspect-[4/3] size-full object-cover transition-transform hover:scale-[1.02]" />
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        aria-label={title}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/95 p-0 text-white backdrop:bg-black/80"
        onClose={() => {
          setOpen(null);
          opener.current?.focus();
        }}
        onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          const start = touchX.current;
          const end = e.changedTouches[0]?.clientX;
          if (start != null && end != null && Math.abs(end - start) > 50) go(end < start ? 1 : -1);
          touchX.current = null;
        }}
      >
        {current && (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="tabular-nums">
                {(open ?? 0) + 1} / {photos.length}
              </span>
              <button type="button" onClick={() => setOpen(null)} className="h-10 rounded-lg px-3 font-bold hover:bg-white/10" autoFocus>
                Close
              </button>
            </div>
            <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- full-size photo from the storage CDN */}
              <img src={current.src} alt={current.alt} className="max-h-full max-w-full object-contain" />
              {photos.length > 1 && (
                <>
                  <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className="absolute top-1/2 left-2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-2xl hover:bg-black/70">
                    ‹
                  </button>
                  <button type="button" onClick={() => go(1)} aria-label="Next photo" className="absolute top-1/2 right-2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-2xl hover:bg-black/70">
                    ›
                  </button>
                </>
              )}
            </div>
            <p className="min-h-12 px-4 py-3 text-center text-sm text-white/85">{current.caption ?? ""}</p>
          </div>
        )}
      </dialog>
    </>
  );
}
