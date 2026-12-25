"use client";

import { useRef, useState } from "react";
import { btn, inputCls } from "@/components/admin/ui";
import { MEDIA_MAX_PHOTOS, MEDIA_MAX_SOURCE_BYTES, type UploadedPhoto } from "@/lib/media/core";
import { preparePhoto, uploadPrepared } from "./upload";

export interface PhotoRow extends UploadedPhoto {
  key: string;
  preview?: string;
  progress?: number;
  error?: string;
  uploading?: boolean;
}

/** Photo rows of a form: resized on the device, uploaded straight to storage, with progress and captions. */
export function usePhotos({ initial, previews, folder, userId, onError }: { initial: UploadedPhoto[]; previews: Record<string, string>; folder: string; userId: string; onError: (text: string) => void }) {
  const [photos, setPhotos] = useState<PhotoRow[]>(initial.map((p) => ({ ...p, key: p.path, preview: previews[p.thumb] })));

  function patch(key: string, p: Partial<PhotoRow>) {
    setPhotos((rows) => rows.map((r) => (r.key === key ? { ...r, ...p } : r)));
  }

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    if (!folder) {
      onError("Choose the team first.");
      return;
    }
    const room = MEDIA_MAX_PHOTOS - photos.length;
    const list = [...files].slice(0, Math.max(0, room));
    if (files.length > room) onError(`At most ${MEDIA_MAX_PHOTOS} photos per submission. Extra photos were skipped.`);
    for (const file of list) {
      const key = `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`;
      setPhotos((rows) => [...rows, { key, path: "", thumb: "", width: 0, height: 0, uploading: true, progress: 0 }]);
      try {
        if (file.size > MEDIA_MAX_SOURCE_BYTES) throw new Error(`${file.name}: larger than 40 MB.`);
        const prepared = await preparePhoto(file);
        const dup = photos.find((p) => p.path.includes(prepared.hash));
        if (dup) throw new Error(`${file.name}: this photo is already in the set.`);
        const preview = URL.createObjectURL(prepared.thumb);
        patch(key, { preview, width: prepared.width, height: prepared.height });
        const { path, thumb } = await uploadPrepared(prepared, folder, userId, (f) => patch(key, { progress: f }));
        setPhotos((rows) => {
          if (rows.some((r) => r.key !== key && r.path === path)) return rows.filter((r) => r.key !== key);
          return rows.map((r) => (r.key === key ? { ...r, path, thumb, uploading: false, progress: 1 } : r));
        });
      } catch (e) {
        patch(key, { uploading: false, error: e instanceof Error ? e.message : "Upload failed." });
      }
    }
  }

  return {
    photos,
    patch,
    addFiles,
    remove: (key: string) => setPhotos((rows) => rows.filter((r) => r.key !== key)),
    uploading: photos.some((p) => p.uploading),
    /** What is saved: finished uploads only. */
    saved: () =>
      photos
        .filter((p) => p.path && !p.error)
        .map((p) => ({ path: p.path, thumb: p.thumb, width: p.width, height: p.height, alt: p.alt ?? "", caption: p.caption ?? "" })),
  };
}

export function PhotosField({ state, disabled = false }: { state: ReturnType<typeof usePhotos>; disabled?: boolean }) {
  const { photos, patch, addFiles, remove } = state;
  const fileRef = useRef<HTMLInputElement>(null);
  const hint = "mt-1 text-xs text-ink-muted";
  return (
      <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold">
            Photos <span className="font-normal text-ink-muted">({photos.length}/{MEDIA_MAX_PHOTOS})</span>
          </h2>
          <button type="button" className={btn.secondary} onClick={() => fileRef.current?.click()} disabled={photos.length >= MEDIA_MAX_PHOTOS || disabled}>
            Add photos
          </button>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={async (e) => {
              const input = e.target;
              await addFiles(input.files);
              input.value = "";
            }} />
        </div>
        <p className={hint}>Photos are resized and location data is removed on your phone before upload. They stay private until an editor publishes them.</p>
        {photos.length > 0 && (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {photos.map((p) => (
              <li key={p.key} className="flex gap-3 rounded-lg border border-line p-2">
                <div className="relative size-24 shrink-0 overflow-hidden rounded-md bg-subtle">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local/signed preview */}
                  {p.preview && <img src={p.preview} alt="" className="size-full object-cover" />}
                  {p.uploading && (
                    <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/20" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((p.progress ?? 0) * 100)} aria-label="Upload progress">
                      <div className="h-full bg-brand-600 transition-[width]" style={{ width: `${Math.round((p.progress ?? 0) * 100)}%` }} />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  {p.error ? (
                    <p className="text-xs font-semibold text-loss">{p.error}</p>
                  ) : p.uploading ? (
                    <p className="text-xs text-ink-muted">{p.width ? `Uploading ${Math.round((p.progress ?? 0) * 100)}%` : "Preparing…"}</p>
                  ) : (
                    <input
                      aria-label="Caption"
                      placeholder="Caption (what is happening)"
                      className={`${inputCls} h-10 text-sm`}
                      maxLength={300}
                      value={p.caption ?? ""}
                      onChange={(e) => patch(p.key, { caption: e.target.value })}
                    />
                  )}
                  <button
                    type="button"
                    className="text-xs font-semibold text-ink-muted underline"
                    disabled={p.uploading}
                    onClick={() => remove(p.key)}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
  );
}
