"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Bauble } from "./FootballOrnaments";
import { FX_KEY, GREETING_KEY, readPref, subscribePrefs, writePref } from "./prefs";

const XMAS = Date.parse("2026-12-24T23:00:00Z"); // 25 Dec 2026, 00:00 WAT
const DAY = 86_400_000;

function countdown(now: number): { big: string; small: string } {
  if (now < XMAS) {
    const d = Math.ceil((XMAS - now) / DAY);
    return { big: String(d), small: d === 1 ? "day to Christmas" : "days to Christmas" };
  }
  if (now < XMAS + DAY) return { big: "25", small: "It's Christmas Day" };
  return { big: "26", small: "Boxing Day cheer" };
}

/** Homepage-only season's greetings card: animated gold border, shimmer title, countdown. TEMPORARY. */
export function SeasonCard({ now }: { now: number }) {
  const path = usePathname();
  const state = useSyncExternalStore(
    subscribePrefs,
    () => `${readPref(GREETING_KEY) === "hidden" ? "h" : "s"}${readPref(FX_KEY) === "off" ? "0" : "1"}`,
    () => "s1",
  );
  if (path !== "/" || state[0] === "h") return null;
  const fx = state[1] === "1";
  const c = countdown(now);
  return (
    <section aria-label="Season's greetings" className="xmas-card relative mt-12 mb-1 overflow-hidden rounded-2xl p-[1.5px] shadow-lg">
      <style>{`
        .xmas-card .xmas-spin { background: conic-gradient(from 0deg, #f29b0c, #ffe08a, #761530, #1f8a5b, #f29b0c 60%, #ffe08a, #a8284a, #f29b0c); animation: xmas-spin 6s linear infinite; }
        .xmas-card .xmas-shine { background: linear-gradient(100deg, #f8b52f 20%, #fff4cf 40%, #f8b52f 60%); background-size: 220% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: xmas-shine 4.5s ease-in-out infinite; }
        .xmas-card .xmas-float { animation: xmas-float 5s ease-in-out infinite; }
        @keyframes xmas-spin { to { transform: translate(-50%, -50%) rotate(360deg); } }
        @keyframes xmas-shine { 0%, 100% { background-position: 100% 0; } 50% { background-position: 0 0; } }
        @keyframes xmas-float { 0%, 100% { transform: translateY(0) rotate(-6deg); } 50% { transform: translateY(-5px) rotate(6deg); } }
        @media (prefers-reduced-motion: reduce) { .xmas-card .xmas-spin, .xmas-card .xmas-shine, .xmas-card .xmas-float { animation: none; } }
      `}</style>
      <div aria-hidden="true" className="xmas-spin absolute top-1/2 left-1/2 aspect-square w-[160%] -translate-x-1/2 -translate-y-1/2" />
      <div className="relative overflow-hidden rounded-[calc(1rem-1.5px)] bg-[radial-gradient(120%_140%_at_0%_0%,#7a1632_0%,#3a0a17_55%,#1c050b_100%)] px-4 py-4 text-white sm:px-6 sm:py-5">
        {/* faint constellation */}
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-40" preserveAspectRatio="none">
          {Array.from({ length: 26 }, (_, i) => (
            <circle key={i} cx={`${(i * 37) % 100}%`} cy={`${(i * 53) % 100}%`} r={i % 5 === 0 ? 1.4 : 0.8} fill="#ffe08a" opacity={0.3 + ((i * 7) % 10) / 14} />
          ))}
        </svg>
        <div className="relative flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold tracking-[0.22em] text-[#ffe08a]/80 uppercase"><span className="max-sm:hidden">EKSU Sports Hub · </span>Season&apos;s greetings</p>
            <h2 className="xmas-shine mt-1 font-display text-[30px] leading-[0.95] font-extrabold uppercase sm:text-[40px]">Merry Christmas</h2>
            <p className="mt-1.5 max-w-xl text-sm text-white/80">
              And a happy new year to every faculty, fan and player.<span className="max-sm:hidden"> Thank you for a brilliant season.</span>
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-center">
            <div className="xmas-float -mb-1">
              <Bauble size={30} body={["#ffd77a", "#f29b0c", "#8a4f00"]} id="card" />
            </div>
            <div className="rounded-xl border border-[#ffe08a]/40 bg-black/25 px-3 py-1.5 text-center backdrop-blur-sm">
              <p className="font-display text-3xl leading-none font-extrabold text-[#ffe08a] tabular-nums sm:text-4xl">{c.big}</p>
              <p className="mt-0.5 max-w-[5.5rem] text-[10px] leading-tight font-bold tracking-wide text-white/75 uppercase">{c.small}</p>
            </div>
          </div>
        </div>
        <div className="relative mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => writePref(FX_KEY, fx ? "off" : "on")}
            aria-pressed={fx}
            className="rounded-full border border-white/25 px-3 py-1 text-xs font-bold text-white/90 hover:bg-white/10"
          >
            Festive effects: {fx ? "on" : "off"}
          </button>
          <button
            type="button"
            onClick={() => writePref(GREETING_KEY, "hidden")}
            className="ml-auto rounded-full px-3 py-1 text-xs font-semibold text-white/65 hover:bg-white/10 hover:text-white"
          >
            Hide
          </button>
        </div>
      </div>
    </section>
  );
}
