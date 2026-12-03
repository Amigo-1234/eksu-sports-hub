"use client";

import Image from "next/image";
import { createContext, useContext, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { NEWS_MEDIA_MAX_BYTES, NEWS_MEDIA_MAX_PHOTOS, newsImageUrl, type NewsImage } from "@/lib/news/media";
import { inputCls } from "./ui";

/** Width/height of a picked photo (read in the browser before upload). */
function dimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("unreadable"));
    };
    img.src = url;
  });
}

type PhotosState = [NewsImage[], Dispatch<SetStateAction<NewsImage[]>>];
const PhotosContext = createContext<PhotosState | null>(null);

/** Shares the story's photo list between the photo editor and the AI assistant. */
export function NewsPhotosProvider({ initial, children }: { initial: NewsImage[]; children: ReactNode }) {
  const state = useState<NewsImage[]>(initial);
  return <PhotosContext.Provider value={state}>{children}</PhotosContext.Provider>;
}

export function useNewsPhotos(): PhotosState {
  const s = useContext(PhotosContext);
  if (!s) throw new Error("useNewsPhotos needs NewsPhotosProvider");
  return s;
}

/**
 * Story photos: upload several, describe each (alt text, required), add an
 * optional caption, reorder (the first is the lead photo) or remove. The list
 * is submitted with the story form as JSON in a hidden field.
 */
export function NewsPhotos({ slugHint }: { slugHint: string }) {
  const [photos, setPhotos] = useNewsPhotos();
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function add(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const room = NEWS_MEDIA_MAX_PHOTOS - photos.length;
    const picked = [...files].slice(0, room);
    if (files.length > room) setError(`At most ${NEWS_MEDIA_MAX_PHOTOS} photos per story.`);
    for (const file of picked) {
      if (file.size > NEWS_MEDIA_MAX_BYTES) {
        setError(`${file.name} is larger than 5 MB.`);
        continue;
      }
      setBusy((n) => n + 1);
      try {
        const size = await dimensions(file);
        const body = new FormData();
        body.set("file", file);
        body.set("slug", slugHint);
        const res = await fetch("/api/admin/news-media", { method: "POST", body });
        const d = await res.json().catch(() => ({}));
        if (!res.ok || !d.ok) throw new Error(d.error ?? "Upload failed");
        setPhotos((p) => [...p, { path: d.path, alt: "", width: size.width, height: size.height }]);
      } catch (e) {
        setError(e instanceof Error && e.message !== "unreadable" ? e.message : `${file.name} could not be read as a photo.`);
      } finally {
        setBusy((n) => n - 1);
      }
    }
    if (input.current) input.current.value = "";
  }

  const update = (i: number, patch: Partial<NewsImage>) => setPhotos((p) => p.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) =>
    setPhotos((p) => {
      const n = [...p];
      const j = i + d;
      if (j < 0 || j >= n.length) return p;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  return (
    <fieldset className="rounded-lg border border-line p-3">
      <legend className="px-1 text-sm font-bold">Photos</legend>
      <input type="hidden" name="images" value={JSON.stringify(photos)} />
      <p className="mb-3 text-xs text-ink-muted">
        JPEG, PNG or WebP, up to 5 MB each. The first photo leads the story. Describe each photo for readers who can&apos;t see it.
      </p>
      {photos.length > 0 && (
        <ol className="mb-3 space-y-3">
          {photos.map((p, i) => (
            <li key={p.path} className="grid gap-2 rounded-lg border border-line bg-canvas p-2 sm:grid-cols-[7rem_1fr]">
              <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-subtle">
                <Image src={newsImageUrl(p.path)} alt="" fill sizes="112px" className="object-cover" />
                {i === 0 && <span className="absolute top-1 left-1 rounded bg-ink px-1.5 text-[10px] font-bold text-white">LEAD</span>}
              </div>
              <div className="grid gap-2">
                <input
                  value={p.alt}
                  onChange={(e) => update(i, { alt: e.target.value.slice(0, 200) })}
                  required
                  placeholder="What the photo shows (required)"
                  aria-label={`Photo ${i + 1} description`}
                  className={inputCls}
                />
                <input
                  value={p.caption ?? ""}
                  onChange={(e) => update(i, { caption: e.target.value.slice(0, 300) })}
                  placeholder="Caption (optional)"
                  aria-label={`Photo ${i + 1} caption`}
                  className={inputCls}
                />
                <div className="flex gap-2 text-sm font-semibold">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="h-9 rounded-md border border-line px-3 disabled:opacity-40">↑ Up</button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === photos.length - 1} className="h-9 rounded-md border border-line px-3 disabled:opacity-40">↓ Down</button>
                  <button type="button" onClick={() => setPhotos((x) => x.filter((_, j) => j !== i))} className="ml-auto h-9 rounded-md px-3 text-loss hover:bg-live-soft">Remove</button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      {error && <p role="alert" className="mb-2 text-sm font-bold text-loss">{error}</p>}
      {photos.length < NEWS_MEDIA_MAX_PHOTOS && (
        <label className="inline-flex h-11 cursor-pointer items-center rounded-lg border-2 border-dashed border-line-strong px-4 text-sm font-bold hover:bg-subtle">
          {busy > 0 ? `Uploading ${busy}…` : "+ Add photos"}
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" aria-label="Add photos" onChange={(e) => void add(e.target.files)} />
        </label>
      )}
    </fieldset>
  );
}
