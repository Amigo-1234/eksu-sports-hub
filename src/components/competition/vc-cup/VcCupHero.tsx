import { WindowCountdown } from "@/components/registration/WindowCountdown";
import { VC_CUP_KICKOFF } from "@/lib/registration/vc-cup";
import { VC_CUP_GROUPS } from "@/lib/vc-cup-draw";
import { Crown } from "./Crown";

/** Tournament hero for the VC Cup competition pages (replaces the standard branded header). */
export function VcCupHero({ subtitle, teams, played, goals, now }: { subtitle: string; teams: number; played: number; goals: number; now: number }) {
  const started = now >= Date.parse(VC_CUP_KICKOFF.iso);
  const stats: [string, number][] = [
    ["Teams", teams],
    ["Groups", VC_CUP_GROUPS.length],
    ["Played", played],
    ["Goals", goals],
  ];
  return (
    <header className="vc-hero relative mb-3 overflow-hidden rounded-[22px] text-white shadow-[0_18px_40px_-18px_rgba(3,10,30,.8)]">
      <style>{`
        .vc-hero { background:
          radial-gradient(90% 60% at 50% -10%, rgba(64,124,214,.55), transparent 70%),
          radial-gradient(70% 45% at 50% 112%, rgba(233,185,73,.42), transparent 70%),
          linear-gradient(180deg, #0d2347 0%, #081429 55%, #04070f 100%); }
        .vc-hero .beam { position:absolute; top:-30%; width:34%; height:160%; background: linear-gradient(90deg, transparent, rgba(255,236,190,.16), transparent); filter: blur(6px); transform: rotate(18deg); animation: vc-sweep 9s ease-in-out infinite; }
        .vc-hero .beam.b2 { animation-delay: -4.5s; transform: rotate(-16deg); }
        @keyframes vc-sweep { 0%,100% { left:-40%; } 50% { left:105%; } }
        .vc-hero .gold { background: linear-gradient(180deg,#fff3c9 0%,#f1c55a 45%,#b8801d 100%); -webkit-background-clip:text; background-clip:text; color:transparent; }
        @media (prefers-reduced-motion: reduce) { .vc-hero .beam { animation:none; left:30%; } }
      `}</style>
      <div aria-hidden="true" className="beam" />
      <div aria-hidden="true" className="beam b2" />
      {/* pitch markings */}
      <svg aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] w-full opacity-[.13]" viewBox="0 0 400 120" preserveAspectRatio="none">
        <path d="M0 120 L60 20 H340 L400 120" fill="none" stroke="#fff" strokeWidth="1.2" />
        <path d="M200 20 V120" stroke="#fff" strokeWidth="1" />
        <ellipse cx="200" cy="78" rx="62" ry="22" fill="none" stroke="#fff" strokeWidth="1" />
      </svg>

      <div className="relative px-5 pt-7 pb-5 text-center sm:px-8 sm:pt-9">
        <Crown className="mx-auto h-9 w-auto drop-shadow-[0_4px_14px_rgba(233,185,73,.55)] sm:h-11" />
        <p className="mt-3 text-[11px] font-bold tracking-[0.32em] text-[#f1c55a] uppercase sm:text-xs">Ekiti State University</p>
        <h1 className="mt-2 font-display leading-[.9] font-extrabold uppercase">
          <span className="block text-[34px] tracking-[0.02em] sm:text-[52px]">Vice Chancellor</span>
          <span className="gold block text-[68px] tracking-[0.03em] drop-shadow-[0_6px_18px_rgba(0,0,0,.45)] sm:text-[104px]">Cup</span>
        </h1>
        <div className="mx-auto mt-1 flex max-w-xs items-center gap-3 sm:max-w-sm">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#f1c55a]/80" />
          <span className="font-display text-xl font-extrabold tracking-[0.14em] sm:text-2xl">2026/2027</span>
          <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#f1c55a]/80" />
        </div>
        <p className="mt-2 text-[13px] font-semibold text-white/75 sm:text-sm">{subtitle}</p>
        <p className="mt-3 font-display text-base font-extrabold tracking-[0.08em] text-[#f1c55a] uppercase italic sm:text-lg">
          Let the battle for the crown begin
        </p>

        <div className="mx-auto mt-5 grid max-w-2xl grid-cols-3 overflow-hidden rounded-2xl border border-white/15 bg-white/[.06] text-left backdrop-blur-sm">
          {[
            [started ? "Kicked off" : "Kick-off", "Tue 15 Dec"],
            ["Time", "10:00 WAT"],
            ["Venue", "University Field"],
          ].map(([k, v], i) => (
            <div key={k} className={`px-3 py-2.5 sm:px-4 ${i ? "border-l border-white/10" : ""}`}>
              <p className="text-[10px] font-bold tracking-[0.18em] text-white/55 uppercase">{k}</p>
              <p className="mt-0.5 font-display text-[15px] leading-tight font-extrabold uppercase sm:text-lg">{v}</p>
            </div>
          ))}
        </div>
        {!started && (
          <p className="mt-2.5 text-[13px] text-[#ffe7a6]">
            <WindowCountdown target={VC_CUP_KICKOFF.iso} serverNow={now} verb="Kicks off" />
          </p>
        )}

        <dl className="mx-auto mt-4 grid max-w-2xl grid-cols-4 gap-2">
          {stats.map(([k, v]) => (
            <div key={k} className="rounded-xl bg-black/25 px-1 py-2 ring-1 ring-[#f1c55a]/20">
              <dd className="gold font-display text-2xl leading-none font-extrabold tabular-nums sm:text-3xl">{v}</dd>
              <dt className="mt-1 text-[10px] font-bold tracking-[0.16em] text-white/60 uppercase">{k}</dt>
            </div>
          ))}
        </dl>
      </div>
    </header>
  );
}
