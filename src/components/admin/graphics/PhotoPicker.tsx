"use client";

import { useState } from "react";
import { btn } from "../ui";

/*
 * Optional player photos for one picture. The site has no photo cleared for
 * publication (registration photos are private identity checks and are never
 * used). The admin picks a file next to the player's name: no matching of
 * faces. It stays in this browser tab and is not uploaded or saved.
 */

const MAX = 640;
async function small(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A saved photo, read through the admin-only route. */
async function saved(id: string): Promise<string> {
  const res = await fetch(`/api/admin/player-photo?player=${id}`);
  if (!res.ok) throw new Error("missing");
  const blob = await res.blob();
  return small(new File([blob], "photo.jpg", { type: blob.type }));
}

export function PhotoPicker({ players, photos, onChange }: { players: { key: string; label: string; saved?: string | null }[]; photos: Record<string, string>; onChange: (p: Record<string, string>) => void }) {
  const [allowed, setAllowed] = useState(false);
  const [error, setError] = useState("");
  const chosen = players.filter((p) => photos[p.key]).length;

  async function pick(key: string, file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      onChange({ ...photos, [key]: await small(file) });
    } catch {
      setError("That file could not be opened as a picture.");
    }
  }

  const library = players.filter((p) => p.saved);
  async function addSaved() {
    setError("");
    const got = await Promise.all(library.map(async (p) => [p.key, await saved(p.saved!).catch(() => "")] as const));
    onChange({ ...photos, ...Object.fromEntries(got.filter(([, d]) => d)) });
    const lost = got.filter(([, d]) => !d).length;
    if (lost) setError(`${lost} saved photo${lost === 1 ? "" : "s"} could not be loaded.`);
  }

  return (
    <details className="rounded-xl border border-line">
      <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-bold">Player photos (optional){chosen > 0 && ` · ${chosen} added`}</summary>
      <div className="border-t border-line p-3">
        <p className="text-sm text-ink-muted">Registration photos are private and are never used. To keep a photo for next time, save it on the player&apos;s page. Photos added below stay on this device.</p>
        {library.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={btn.secondary} onClick={() => void addSaved()}>
              Use saved photos ({library.length})
            </button>
            {library.some((p) => photos[p.key]) && (
              <button type="button" className={btn.ghost} onClick={() => onChange({})}>
                Remove all
              </button>
            )}
          </div>
        )}
        <label className="mt-2 flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-brand-700"
            checked={allowed}
            onChange={(e) => {
              setAllowed(e.target.checked);
              if (!e.target.checked) onChange({});
            }}
          />
          The players agreed to be shown, and we may use these photos.
        </label>
        {allowed && (
          <ul className="mt-1 divide-y divide-line">
            {players.map((p) => (
              <li key={p.key} className="flex min-h-11 items-center gap-3 py-1.5 text-sm">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
                {photos[p.key] && <img src={photos[p.key]} alt="" className="size-9 rounded-full object-cover object-[50%_22%]" />}
                <span className="min-w-0 flex-1 break-words">{p.label}</span>
                {photos[p.key] ? (
                  <button type="button" className={btn.small} onClick={() => onChange(Object.fromEntries(Object.entries(photos).filter(([k]) => k !== p.key)))}>
                    Remove
                  </button>
                ) : (
                  <label className={`${btn.small} cursor-pointer has-focus-visible:outline-2`}>
                    Choose
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={`Photo of ${p.label}`} onChange={(e) => void pick(p.key, e.target.files?.[0])} />
                  </label>
                )}
              </li>
            ))}
          </ul>
        )}
        <p aria-live="polite" className="text-sm font-semibold text-loss empty:hidden">{error}</p>
      </div>
    </details>
  );
}
