"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { THEME_CLASS } from "@/lib/theme";
import { readPref, SNOW_KEY, subscribePrefs } from "./prefs";

type Flake = { x: number; y: number; r: number; vy: number; sway: number; ph: number; a: number };

/**
 * Light snowfall over the page. Never blocks taps (pointer-events: none), sits under the
 * header, skips itself for reduced-motion users, and pauses while the tab is hidden.
 */
export function Snowfall() {
  const on = useSyncExternalStore(subscribePrefs, () => readPref(SNOW_KEY) !== "off", () => false);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!on || !canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0, h = 0, raf = 0, last = performance.now(), frame = 0, dark = false;
    let flakes: Flake[] = [];
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const make = (anywhere: boolean): Flake => {
      const r = 1 + Math.random() * 2.6;
      return { x: Math.random() * w, y: anywhere ? Math.random() * h : -8, r, vy: 18 + r * 14 + Math.random() * 10, sway: 8 + Math.random() * 22, ph: Math.random() * 6.28, a: 0.45 + Math.random() * 0.5 };
    };
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.round(Math.min(110, Math.max(28, w / 14)));
      while (flakes.length < target) flakes.push(make(true));
      flakes = flakes.slice(0, target);
    };
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (frame++ % 60 === 0) dark = !!document.querySelector(`[data-theme-root].${THEME_CLASS}`);
      ctx.clearRect(0, 0, w, h);
      // white flakes on dark; icy blue with a soft edge on the light theme so they stay visible
      ctx.fillStyle = dark ? "#ffffff" : "#86a7cf";
      for (const f of flakes) {
        f.y += f.vy * dt;
        f.ph += dt * 1.3;
        const x = f.x + Math.sin(f.ph) * f.sway * 0.3;
        if (f.y > h + 8) Object.assign(f, make(false));
        ctx.globalAlpha = f.a * (dark ? 0.85 : 0.9);
        ctx.beginPath();
        ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    const onVis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    resize();
    raf = requestAnimationFrame(tick);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
      ctx.clearRect(0, 0, w, h);
    };
  }, [on]);

  if (!on) return null;
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 h-dvh w-screen" />;
}
