"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { PlayerPhotoInfo } from "@/lib/admin/data/photos";
import { formatDateOnly } from "@/lib/admin/time";
import { btn, Field, inputCls, selectCls } from "./ui";

/** Save, replace or remove the photo a player allowed us to use in graphics. */
export function PlayerPhoto({ playerId, name, photo, today }: { playerId: string; name: string; photo: PlayerPhotoInfo | null; today: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function send(fd: FormData, good: string) {
    setBusy(true);
    setMsg(null);
    fd.set("player_id", playerId);
    try {
      const res = await fetch("/api/admin/player-photo", { method: "POST", body: fd });
      const out = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      setMsg(out.ok ? { ok: true, text: good } : { ok: false, text: out.error ?? "The photo could not be saved. Try again." });
      router.refresh();
      return Boolean(out.ok);
    } catch {
      setMsg({ ok: false, text: "No connection. Try again." });
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (await send(new FormData(form), "Photo saved. It can now be used in graphics.")) form.reset();
  }

  return (
    <>
      {photo && (
        <div className="mb-4 flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- private, admin-only file */}
          <img src={`/api/admin/player-photo?player=${playerId}&v=${encodeURIComponent(photo.created_at)}`} alt={name} className="size-24 rounded-full border border-line object-cover object-[50%_22%]" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">
              {photo.consent_by === "GUARDIAN" ? "Parent or guardian agreed" : "Player agreed"} on {formatDateOnly(photo.consent_on)}
            </p>
            <p className="break-words text-ink-muted">
              {photo.consent_note}
              {photo.credit && ` · Photo: ${photo.credit}`}
            </p>
            <button
              type="button"
              className={`${btn.small} mt-2`}
              disabled={busy}
              onClick={() => {
                if (!confirm(`Delete the saved photo of ${name}? Pictures already shared are not changed.`)) return;
                const fd = new FormData();
                fd.set("remove", "1");
                void send(fd, "Photo deleted.");
              }}
            >
              Delete photo
            </button>
          </div>
        </div>
      )}
      <form onSubmit={submit} aria-busy={busy}>
        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
          <Field label={photo ? "New photo" : "Photo"} hint="JPEG, PNG or WebP, at most 6 MB">
            <input type="file" name="file" required accept="image/jpeg,image/png,image/webp" className={inputCls} />
          </Field>
          <Field label="Who gave permission?" hint="Under 18: a parent or guardian">
            <select name="consent_by" required defaultValue="" className={selectCls}>
              <option value="" disabled>
                Choose
              </option>
              <option value="PLAYER">The player (18 or older)</option>
              <option value="GUARDIAN">A parent or guardian</option>
            </select>
          </Field>
          <Field label="Date of permission">
            <input type="date" name="consent_on" required max={today} className={inputCls} />
          </Field>
          <Field label="How was it given?" hint="e.g. “Signed form” or “WhatsApp message to the PRO”">
            <input name="consent_note" required minLength={3} maxLength={200} className={inputCls} />
          </Field>
          <Field label="Photographer (optional)">
            <input name="credit" maxLength={80} className={inputCls} />
          </Field>
          <label className="flex min-h-11 items-start gap-3 text-sm sm:col-span-2">
            <input type="checkbox" name="agreed" required className="mt-0.5 size-5 shrink-0 accent-brand-700" />
            This is {name}, permission was given for club and match graphics, and we may use this photo.
          </label>
          <div>
            <button className={btn.primary}>{busy ? "Saving…" : photo ? "Replace photo" : "Save photo"}</button>
          </div>
        </fieldset>
      </form>
      <p aria-live="polite" className={`mt-3 text-sm font-semibold empty:hidden ${msg?.ok ? "text-win" : "text-loss"}`}>
        {msg?.text}
      </p>
    </>
  );
}
