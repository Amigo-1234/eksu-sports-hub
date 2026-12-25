"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronRightIcon, DownloadIcon } from "@/components/ui/icons";

export interface GalleryPhoto {
  src: string;
  /** Small ready-made copy (Media Centre). Without one, a resized copy of `src` is used. */
  thumb?: string;
  width: number;
  height: number;
  alt: string;
  caption?: string;
}

const ratio = (p: GalleryPhoto) => Math.min(2.4, Math.max(0.5, p.width / p.height));

/**
 * Photo gallery: rows of photos in their own proportions (nothing cropped,
 * every box sized before its photo loads) and a full-screen viewer with
 * native swiping, arrow keys and Esc. The viewer loads only the photo on
 * screen and its neighbours, sized for the device.
 */
export function Gallery({ photos, title, downloadAs }: { photos: GalleryPhoto[]; title: string; /** File name for a download link in the viewer; omit for none. */ downloadAs?: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const large = photos.length <= 2;

  return (
    <>
      <ul className={large ? "grid gap-2" : "flex flex-wrap gap-1.5 [--row:8.5rem] sm:gap-2 sm:[--row:16rem]"}>
        {photos.map((p, i) => {
          const r = ratio(p);
          return (
            <li key={p.src} className="min-w-0" style={large ? { width: `min(100%, calc(75svh * ${r}))` } : ({ flexGrow: r * 100, flexBasis: `calc(var(--row) * ${r.toFixed(3)})` } as CSSProperties)}>
              <button
                type="button"
                className="relative block w-full overflow-hidden rounded-lg bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                style={{ aspectRatio: r }}
                onClick={(e) => {
                  opener.current = e.currentTarget;
                  setOpen(i);
                }}
                aria-label={`Open photo ${i + 1} of ${photos.length}: ${p.caption ?? p.alt}`}
              >
                {p.thumb && !large ? (
                  // eslint-disable-next-line @next/next/no-img-element -- ready-made 640 px copy from the storage CDN
                  <img src={p.thumb} alt={p.alt} loading={i < 4 ? "eager" : "lazy"} decoding="async" className="absolute inset-0 size-full object-cover" />
                ) : (
                  <Image src={p.src} alt={p.alt} fill priority={large && i === 0} sizes={large ? "(min-width: 1024px) 60rem, 100vw" : "(min-width: 640px) 20rem, 50vw"} className="object-cover" />
                )}
              </button>
            </li>
          );
        })}
        {/* Takes up the slack of the last row, so its photos keep their size. */}
        {!large && <li aria-hidden="true" className="h-0 grow-[9999] basis-0" />}
      </ul>
      {open !== null && (
        <Viewer
          photos={photos}
          title={title}
          start={open}
          downloadAs={downloadAs}
          onClose={() => {
            setOpen(null);
            opener.current?.focus();
          }}
        />
      )}
    </>
  );
}

function downloadLink(p: GalleryPhoto, i: number, name: string) {
  const file = `${name}-${i + 1}.${p.src.split(".").pop()?.slice(0, 4) ?? "jpg"}`;
  // Photos in storage are on another address, where only the server can name the file.
  return { href: p.src.startsWith("http") ? `${p.src}?download=${encodeURIComponent(file)}` : p.src, download: file };
}

function Viewer({ photos, title, start, downloadAs, onClose }: { photos: GalleryPhoto[]; title: string; start: number; downloadAs?: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(start);
  const many = photos.length > 1;

  const show = (i: number, smooth = true) => {
    const el = track.current;
    if (!el || i < 0 || i >= photos.length) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: i * el.clientWidth, behavior: smooth && !still ? "smooth" : "instant" });
  };

  useEffect(() => {
    dialog.current?.showModal();
    show(start, false);
    // The page behind must not scroll while the viewer is open.
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = before;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the viewer opens
  }, []);

  // Turning the phone changes the width: stay on the same photo.
  useEffect(() => {
    const onResize = () => show(index, false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `show` only reads refs
  }, [index]);

  const current = photos[index];
  const arrow = "absolute top-1/2 hidden size-12 -translate-y-1/2 place-items-center rounded-full bg-black/60 hover:bg-black/80 disabled:opacity-30 sm:grid";
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 text-white"
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") show(index + 1);
        else if (e.key === "ArrowLeft") show(index - 1);
        else return;
        e.preventDefault();
      }}
    >
      <div className="flex h-full flex-col">
        <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-3 text-sm">
          <span className="tabular-nums" aria-live="polite">
            <span className="sr-only">Photo </span>
            {index + 1} / {photos.length}
          </span>
          <span className="flex items-center">
            {downloadAs && (
              <a {...downloadLink(current, index, downloadAs)} className="inline-flex h-11 items-center gap-1.5 rounded-lg px-3 font-semibold hover:bg-white/10">
                <DownloadIcon size={16} /> Download
              </a>
            )}
            <button type="button" onClick={() => dialog.current?.close()} className="h-11 rounded-lg px-3 font-bold hover:bg-white/10" autoFocus>
              Close
            </button>
          </span>
        </div>
        <div className="relative min-h-0 flex-1">
          <div
            ref={track}
            className="scrollbar-none flex h-full snap-x snap-mandatory overflow-x-auto overscroll-contain"
            onScroll={(e) => {
              const el = e.currentTarget;
              const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
              if (i !== index && photos[i]) setIndex(i);
            }}
          >
            {photos.map((p, i) => (
              <div key={p.src} className="relative h-full w-full shrink-0 snap-center snap-always" aria-hidden={i !== index}>
                {Math.abs(i - index) <= 1 && (
                  <Image
                    src={p.src}
                    alt={p.alt}
                    fill
                    loading="eager"
                    sizes="100vw"
                    className="object-contain"
                    // The small copy is already loaded: shown until the sharp one arrives.
                    style={p.thumb ? { backgroundImage: `url("${p.thumb}")`, backgroundSize: "contain", backgroundPosition: "center", backgroundRepeat: "no-repeat" } : undefined}
                  />
                )}
              </div>
            ))}
          </div>
          {many && (
            <>
              <button type="button" onClick={() => show(index - 1)} disabled={index === 0} aria-label="Previous photo" className={`${arrow} left-3`}>
                <ChevronRightIcon size={22} className="rotate-180" />
              </button>
              <button type="button" onClick={() => show(index + 1)} disabled={index === photos.length - 1} aria-label="Next photo" className={`${arrow} right-3`}>
                <ChevronRightIcon size={22} />
              </button>
            </>
          )}
        </div>
        <p className="min-h-14 shrink-0 px-4 py-3 text-center text-sm text-white/85 [padding-bottom:max(0.75rem,env(safe-area-inset-bottom))]">{current.caption ?? ""}</p>
      </div>
    </dialog>
  );
}
