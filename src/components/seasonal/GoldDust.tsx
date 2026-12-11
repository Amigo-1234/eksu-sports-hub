"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { THEME_CLASS } from "@/lib/theme";
import { FX_KEY, readPref, subscribePrefs } from "./prefs";

type P = { x: number; y: number; z: number; s: number; vy: number; vx: number; ph: number; tw: number; rot: number; star: boolean };
type Orb = { x: number; y: number; r: number; c: string; vx: number; vy: number; ph: number };

/**
 * Rising golden star-dust with soft bokeh, in depth layers that parallax with scroll.
 * Never blocks taps, sits under the header, skipped for reduced motion, paused when hidden. TEMPORARY.
 */
export function GoldDust() {
  const on = useSyncExternalStore(subscribePrefs, () => readPref(FX_KEY) !== "off", () => false);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!on || !canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = 0, h = 0, raf = 0, last = performance.now(), frame = 0, dark = false;
    let ps: P[] = [];
    let orbs: Orb[] = [];
    const make = (anywhere: boolean): P => {
      const z = 0.25 + Math.random() * 0.75; // depth: 1 = near
      return {
        x: Math.random() * w, y: anywhere ? Math.random() * h : h + 10, z,
        s: (0.6 + Math.random() * 1.2) * (0.6 + z), vy: -(5 + 16 * z), vx: (Math.random() - 0.5) * 6,
        ph: Math.random() * 6.28, tw: 0.8 + Math.random() * 2.2, rot: Math.random() * 6.28, star: Math.random() < 0.32,
      };
    };
    const resize = () => {
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(80, Math.max(26, w / 16)));
      while (ps.length < n) ps.push(make(true));
      ps = ps.slice(0, n);
      const COLS = ["242,155,12", "168,40,74", "31,138,91", "248,181,47"];
      orbs = Array.from({ length: w < 640 ? 4 : 7 }, (_, i) => ({
        x: Math.random() * w, y: Math.random() * h, r: 40 + Math.random() * 90, c: COLS[i % COLS.length],
        vx: (Math.random() - 0.5) * 6, vy: -2 - Math.random() * 4, ph: Math.random() * 6.28,
      }));
    };
    const star = (x: number, y: number, r: number, rot: number) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath();
      for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.28 : r; const a = (i * Math.PI) / 4; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill(); ctx.restore();
    };
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (frame++ % 60 === 0) dark = !!document.querySelector(`[data-theme-root].${THEME_CLASS}`);
      const sy = window.scrollY;
      ctx.clearRect(0, 0, w, h);
      // bokeh
      ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
      for (const o of orbs) {
        o.ph += dt * 0.4; o.x += o.vx * dt; o.y += o.vy * dt;
        if (o.y < -o.r) { o.y = h + o.r; o.x = Math.random() * w; }
        if (o.x < -o.r) o.x = w + o.r; else if (o.x > w + o.r) o.x = -o.r;
        const y = (((o.y - sy * 0.05) % (h + 2 * o.r)) + h + 2 * o.r) % (h + 2 * o.r) - o.r;
        const a = (dark ? 0.1 : 0.06) * (0.7 + 0.3 * Math.sin(o.ph));
        const g = ctx.createRadialGradient(o.x, y, 0, o.x, y, o.r);
        g.addColorStop(0, `rgba(${o.c},${a})`); g.addColorStop(1, `rgba(${o.c},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(o.x, y, o.r, 0, Math.PI * 2); ctx.fill();
      }
      // star-dust
      for (const p of ps) {
        p.ph += dt * p.tw; p.y += p.vy * dt; p.x += (p.vx + Math.sin(p.ph * 0.7) * 4) * dt; p.rot += dt * 0.3;
        if (p.y < -10) Object.assign(p, make(false));
        const y = (((p.y - sy * 0.12 * p.z) % (h + 20)) + h + 20) % (h + 20) - 10;
        const tw = 0.45 + 0.55 * Math.abs(Math.sin(p.ph));
        ctx.globalAlpha = tw * (0.35 + 0.65 * p.z) * (dark ? 1 : 0.9);
        ctx.fillStyle = dark ? (p.star ? "#ffe3a3" : "#f8c45a") : p.star ? "#d48a06" : "#e0a12a";
        if (p.star) star(p.x, y, p.s * 3.2, p.rot);
        else { ctx.beginPath(); ctx.arc(p.x, y, p.s, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(tick);
    };
    const onVis = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } };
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
