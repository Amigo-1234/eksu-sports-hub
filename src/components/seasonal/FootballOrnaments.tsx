"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { FX_KEY, readPref, subscribePrefs } from "./prefs";

/** Each bauble: where it hangs, string length, size, colours. Phones show only the two on the right (titles sit left). */
const ORNS = [
  { left: "3%", len: 6, size: 26, body: ["#c8385c", "#761530", "#3d0a18"], wide: true },
  { left: "11%", len: 14, size: 22, body: ["#ffd77a", "#f29b0c", "#8a4f00"], wide: true },
  { left: "19%", len: 4, size: 18, body: ["#4fd08f", "#1f8a5b", "#0b3d27"], wide: true },
  { left: "50%", len: 10, size: 20, body: ["#ffd77a", "#f29b0c", "#8a4f00"], wide: true },
  { left: "81%", len: 5, size: 18, body: ["#c8385c", "#761530", "#3d0a18"], wide: true },
  { left: "87%", len: 13, size: 22, body: ["#4fd08f", "#1f8a5b", "#0b3d27"], wide: false },
  { left: "96%", len: 6, size: 26, body: ["#ffd77a", "#f29b0c", "#8a4f00"], wide: false },
];

export function Bauble({ size, body, id }: { size: number; body: string[]; id: string }) {
  // football panels: centre pentagon + edge patches, clipped to the sphere
  const pent = (cx: number, cy: number, r: number, rot: number) =>
    Array.from({ length: 5 }, (_, i) => {
      const a = rot + (i * 2 * Math.PI) / 5;
      return `${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`;
    }).join(" ");
  return (
    <svg width={size} height={size + 6} viewBox="0 0 40 46" className="block overflow-visible drop-shadow-[0_4px_6px_rgba(0,0,0,0.35)]">
      <defs>
        <radialGradient id={`b${id}`} cx="35%" cy="38%" r="70%">
          <stop offset="0" stopColor={body[0]} />
          <stop offset="0.55" stopColor={body[1]} />
          <stop offset="1" stopColor={body[2]} />
        </radialGradient>
        <linearGradient id={`c${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#8a6a1c" />
          <stop offset="0.5" stopColor="#ffe08a" />
          <stop offset="1" stopColor="#8a6a1c" />
        </linearGradient>
        <clipPath id={`k${id}`}>
          <circle cx="20" cy="26" r="17" />
        </clipPath>
      </defs>
      <circle cx="20" cy="2.5" r="2.2" fill="none" stroke="#d9b45a" strokeWidth="1.2" />
      <rect x="15.5" y="4.5" width="9" height="5" rx="1.2" fill={`url(#c${id})`} />
      <circle cx="20" cy="26" r="17" fill={`url(#b${id})`} />
      <g clipPath={`url(#k${id})`} fill="#000" opacity="0.28" stroke="rgba(255,255,255,0.35)" strokeWidth="0.6">
        <polygon points={pent(20, 26, 6.2, -Math.PI / 2)} />
        {Array.from({ length: 5 }, (_, i) => {
          const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
          return <polygon key={i} points={pent(20 + Math.cos(a) * 15.5, 26 + Math.sin(a) * 15.5, 5.6, a + Math.PI / 5)} />;
        })}
      </g>
      <ellipse cx="13.5" cy="18.5" rx="5.5" ry="3.4" fill="#fff" opacity="0.45" transform="rotate(-30 13.5 18.5)" />
      <circle cx="11.6" cy="17.4" r="1.3" fill="#fff" opacity="0.85" />
    </svg>
  );
}

/**
 * Football baubles hanging from the header. Each one is a damped pendulum that gets a push
 * when the page scrolls, plus a slow idle sway. Decorative: never takes taps. TEMPORARY.
 */
export function FootballOrnaments() {
  const on = useSyncExternalStore(subscribePrefs, () => readPref(FX_KEY) !== "off", () => true);
  const refs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (!on || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const st = ORNS.map((o, i) => ({ th: 0, om: 0, k: 9.8 / ((o.len + 30) / 18), ph: i * 1.7 }));
    let raf = 0, last = performance.now(), lastY = window.scrollY, t = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now; t += dt;
      const dy = window.scrollY - lastY; lastY = window.scrollY;
      const kick = Math.max(-1, Math.min(1, dy / 40));
      st.forEach((s, i) => {
        const idle = 0.05 * Math.sin(t * 0.9 + s.ph);
        s.om += (-s.k * s.th - 1.1 * s.om + idle) * dt + kick * (i % 2 ? 0.9 : -0.9) * 0.12;
        s.th = Math.max(-0.7, Math.min(0.7, s.th + s.om * dt));
        const el = refs.current[i];
        if (el) el.style.transform = `rotate(${(s.th * 57.3).toFixed(2)}deg)`;
      });
      raf = requestAnimationFrame(tick);
    };
    const onVis = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    raf = requestAnimationFrame(tick);
    document.addEventListener("visibilitychange", onVis);
    return () => { cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", onVis); };
  }, [on]);

  if (!on) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full h-0">
      {ORNS.map((o, i) => (
        <div
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          className={`absolute top-0 origin-top ${o.wide ? "max-md:hidden" : ""}`}
          style={{ left: o.left, marginLeft: -o.size / 2 }}
        >
          <div className="mx-auto w-px bg-gradient-to-b from-[#d9b45a]/40 to-[#d9b45a]" style={{ height: o.len }} />
          <Bauble size={o.size} body={o.body} id={`orn${i}`} />
        </div>
      ))}
    </div>
  );
}
