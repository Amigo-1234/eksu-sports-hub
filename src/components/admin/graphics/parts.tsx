"use client";

/* eslint-disable @next/next/no-img-element -- plain <img> with inlined data, so the PNG export is exact */
import type { CSSProperties } from "react";
import { fitText, GOLD, type GraphicTeam } from "@/lib/graphics/match-graphic";

/* Pieces every graphic shares: type, crests, pitch markings and the brand line. Inline styles only. */

export const DISPLAY = "var(--font-barlow), var(--font-inter), sans-serif";
export const BODY = "var(--font-inter), ui-sans-serif, system-ui, sans-serif";
const SITE = "www.eksusportshub.com.ng";
export const caps: CSSProperties = { fontFamily: DISPLAY, fontWeight: 800, textTransform: "uppercase", lineHeight: 1 };
export const col: CSSProperties = { display: "flex", flexDirection: "column", alignItems: "center" };

export type Assets = Record<string, string>;

export function Crest({ team, crests, size }: { team: GraphicTeam; crests: Assets; size: number }) {
  const src = team.crest ? crests[team.crest] : undefined;
  if (src) return <img src={src} alt="" style={{ width: size, height: size, objectFit: "contain", flex: "none", display: "block" }} />;
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" style={{ flex: "none", display: "block" }}>
      <path d="M22 1.5 39 6.5v14.2c0 10-7 17.6-17 21.8C12 38.3 5 30.7 5 20.7V6.5L22 1.5Z" fill={team.primary} stroke="#fff" strokeOpacity="0.55" strokeWidth="0.8" />
      <path d="M22 4.6 36 8.8v11.9c0 8.5-5.9 15-14 18.7-8.1-3.7-14-10.2-14-18.7V8.8l14-4.2Z" fill="none" stroke={team.secondary} strokeOpacity="0.45" />
      <text x="22" y="25.5" textAnchor="middle" fontSize={team.code.length > 3 ? 10 : 12.5} fontWeight="800" style={{ fontFamily: DISPLAY }} fill={team.secondary}>
        {team.code}
      </text>
    </svg>
  );
}

export function Name({ text, width, max, min = 30, lines = 2, color = "#fff", align = "center" }: { text: string; width: number; max: number; min?: number; lines?: number; color?: string; align?: "center" | "left" | "right" }) {
  const fit = fitText(text || " ", { width, max, min, lines });
  return (
    <div style={{ ...caps, width, fontSize: fit.size, lineHeight: 0.98, color, textAlign: align }}>
      {fit.lines.map((l, i) => (
        <div key={i} style={{ whiteSpace: "nowrap" }}>
          {l}
        </div>
      ))}
    </div>
  );
}

/** Pitch markings: halfway line, centre circle and penalty areas. */
export function Pitch({ w, h, color, opacity }: { w: number; h: number; color: string; opacity: number }) {
  const box = { w: w * 0.56, h: h * 0.13 };
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", inset: 0 }} fill="none" stroke={color} strokeOpacity={opacity} strokeWidth="3">
      {Array.from({ length: 6 }, (_, i) => (
        <rect key={i} x="0" y={(i * 2 * h) / 12} width={w} height={h / 12} fill={color} fillOpacity={opacity * 0.16} stroke="none" />
      ))}
      <path d={`M0 ${h / 2}H${w}`} />
      <circle cx={w / 2} cy={h / 2} r={w * 0.25} />
      <rect x={(w - box.w) / 2} y={-3} width={box.w} height={box.h} />
      <rect x={(w - box.w) / 2} y={h - box.h + 3} width={box.w} height={box.h} />
      <path d={`M${w * 0.4} ${box.h - 3}a${w * 0.12} ${w * 0.12} 0 0 0 ${w * 0.2} 0M${w * 0.4} ${h - box.h + 3}a${w * 0.12} ${w * 0.12} 0 0 1 ${w * 0.2} 0`} />
    </svg>
  );
}

export function Brand({ color = "#fff", accent = GOLD, crests, size = 1 }: { color?: string; accent?: string; crests: Assets; size?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16 * size }}>
      <div style={{ width: 64 * size, height: 64 * size, borderRadius: "50%", background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
        {crests[LOGO] && <img src={crests[LOGO]} alt="" style={{ width: 46 * size, height: 46 * size, objectFit: "contain" }} />}
      </div>
      <div>
        <div style={{ ...caps, fontSize: 32 * size, letterSpacing: "0.05em", color, whiteSpace: "nowrap" }}>EKSU Sports Hub</div>
        <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 19 * size, color: accent, marginTop: 5 * size, whiteSpace: "nowrap" }}>{SITE}</div>
      </div>
    </div>
  );
}
export const LOGO = "/brand/eksu-crest-192.png";

/** An approved photo in a circle: cropped, never stretched. */
export function Photo({ src, size, ring = GOLD }: { src: string; size: number; ring?: string }) {
  return <img src={src} alt="" style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", objectPosition: "50% 22%", border: `${Math.max(3, size * 0.03)}px solid ${ring}`, boxSizing: "border-box", flex: "none", display: "block" }} />;
}
