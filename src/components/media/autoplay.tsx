"use client";

import { useSyncExternalStore } from "react";

/*
 * When may a feed video start by itself (always silent)?
 *
 * A YouTube player costs about 1 MB before the first second of video, so
 * autoplay on phones would spend visitors' data without asking. It is allowed
 * only on a computer (mouse, wide screen) whose browser confirms a fast,
 * unmetered connection, when neither Data Saver nor "reduce motion" is on, and
 * the visitor has not switched it off. Browsers that don't report the
 * connection (Safari, Firefox) and all phones use tap-to-play.
 */
const KEY = "eksu-media-autoplay";
const listeners = new Set<() => void>();

interface Connection {
  saveData?: boolean;
  effectiveType?: string;
  type?: string;
}

/** Could this device autoplay at all? */
function supported(): boolean {
  const c = (navigator as Navigator & { connection?: Connection }).connection;
  return (
    !!c &&
    !c.saveData &&
    c.effectiveType === "4g" &&
    c.type !== "cellular" &&
    window.matchMedia("(min-width: 1024px) and (hover: hover) and (pointer: fine)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function wanted(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
const no = () => false;

export const useAutoplay = () => useSyncExternalStore(subscribe, () => supported() && wanted(), no);

/** "Autoplay videos" switch, shown only where autoplay can happen. */
export function AutoplaySwitch() {
  const available = useSyncExternalStore(subscribe, supported, no);
  const on = useSyncExternalStore(subscribe, wanted, no);
  if (!available) return null;
  const toggle = () => {
    try {
      localStorage.setItem(KEY, on ? "off" : "on");
    } catch {
      /* private mode */
    }
    listeners.forEach((l) => l());
  };
  return (
    <button type="button" role="switch" aria-checked={on} onClick={toggle} className="flex h-11 w-full items-center justify-between text-sm font-semibold">
      Autoplay videos (silent)
      <span aria-hidden="true" className={`relative h-6 w-10 rounded-full transition-colors ${on ? "bg-brand-700" : "bg-line-strong"}`}>
        <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-4" : ""}`} />
      </span>
    </button>
  );
}
