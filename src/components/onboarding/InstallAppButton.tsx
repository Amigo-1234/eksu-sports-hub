"use client";

import { useCallback, useSyncExternalStore } from "react";
import { installPrompt, isInstalled, isIosNonSafari, onInstallPromptChange, promptInstall } from "./install-prompt";

/**
 * One-tap install where the browser supports it (Chrome, Edge, Samsung
 * Internet on Android and desktop). Elsewhere it says what to do instead.
 * The written steps on the page work without this button (and without JS).
 */
export function InstallAppButton() {
  const subscribe = useCallback((cb: () => void) => onInstallPromptChange(cb), []);
  const canPrompt = useSyncExternalStore(subscribe, () => installPrompt() !== null, () => false);
  const installed = useSyncExternalStore(subscribe, isInstalled, () => false);
  const platform = useSyncExternalStore(
    () => () => {},
    () => {
      const ua = navigator.userAgent;
      if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return isIosNonSafari(ua) ? "ios-other" : "ios";
      return /Android/.test(ua) ? "android" : "desktop";
    },
    () => "unknown",
  );

  if (installed) {
    return <p className="rounded-lg bg-win/10 px-3 py-2 text-sm font-semibold text-win">EKSU Sports Hub is installed on this device. Open it from your Home Screen or app list.</p>;
  }
  if (canPrompt) {
    return (
      <button
        type="button"
        onClick={() => void promptInstall()}
        className="inline-flex h-12 items-center justify-center rounded-full bg-brand-700 px-6 text-base font-bold text-white hover:bg-brand-800"
      >
        Install EKSU Sports Hub
      </button>
    );
  }
  const hint =
    platform === "ios"
      ? "On iPhone: tap the Share button, then “Add to Home Screen” (steps below)."
      : platform === "ios-other"
        ? "On iPhone, open this page in Safari to add EKSU Sports Hub to your Home Screen."
        : platform === "android"
          ? "Open your browser menu (⋮) and tap “Install app” or “Add to Home screen” (steps below)."
          : platform === "desktop"
            ? "In Chrome or Edge, use the install icon in the address bar, or the browser menu → “Install EKSU Sports Hub”."
            : null;
  return hint ? <p className="rounded-lg bg-subtle px-3 py-2 text-sm font-semibold">{hint}</p> : null;
}
