"use client";

import { useSyncExternalStore } from "react";
import { GREETING_KEY, readPref, SNOW_KEY, subscribePrefs, writePref } from "./prefs";

/** Slim, dismissible greeting under the header with a snow on/off switch. TEMPORARY. */
export function ChristmasGreeting() {
  // null on the server: nothing renders until we know whether this visitor dismissed it
  const state = useSyncExternalStore(
    subscribePrefs,
    () => `${readPref(GREETING_KEY) === "hidden" ? "h" : "s"}${readPref(SNOW_KEY) === "off" ? "0" : "1"}`,
    () => null,
  );
  if (!state || state[0] === "h") return null;
  const snowOn = state[1] === "1";
  return (
    <div className="relative z-[35] border-b border-line bg-gradient-to-r from-brand-800 via-brand-700 to-brand-800 text-white">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 pt-[18px] pb-1.5 text-[13px] sm:px-4">
        <span aria-hidden="true">🎄</span>
        <p className="min-w-0 flex-1 truncate font-semibold">
          <span className="sm:hidden">Merry Christmas, EKSU!</span>
          <span className="max-sm:hidden">
            Merry Christmas from EKSU Sports Hub <span className="font-normal text-white/75">· season&apos;s greetings to every faculty</span>
          </span>
        </p>
        <button
          type="button"
          onClick={() => writePref(SNOW_KEY, snowOn ? "off" : "on")}
          aria-pressed={snowOn}
          className="shrink-0 rounded-full border border-white/30 px-2.5 py-0.5 text-xs font-bold hover:bg-white/10"
        >
          ❄ Snow {snowOn ? "on" : "off"}
        </button>
        <button
          type="button"
          onClick={() => writePref(GREETING_KEY, "hidden")}
          aria-label="Hide Christmas greeting"
          className="grid size-7 shrink-0 place-items-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"
        >
          ×
        </button>
      </div>
    </div>
  );
}
