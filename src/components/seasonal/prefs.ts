"use client";

// Per-visitor Christmas preferences (snow on/off, greeting dismissed). TEMPORARY, see src/lib/seasonal.ts.
const EVENT = "eksu-xmas-prefs";
export const FX_KEY = "eksu-xmas-fx"; // "off" = no moving effects
export const GREETING_KEY = "eksu-xmas-card-2026"; // "hidden" = dismissed

export function readPref(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePref(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private mode: the choice just won't persist */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function subscribePrefs(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
