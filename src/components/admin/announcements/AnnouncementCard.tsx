"use client";

/* eslint-disable @next/next/no-img-element -- plain <img> so html-to-image can inline the same-origin files */
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { ACCENTS, CARD_FORMATS, type AnnouncementContent, type CardFormatId } from "@/lib/announcements";

/*
 * The announcement card itself, drawn at its real design size (CARD_FORMATS) with
 * inline styles only, so the on-screen preview, the PNG export and the print copy
 * are pixel-identical. Long text shrinks to fit (down to 72%); past that the
 * editor is told the card overflows.
 */

const GOLD = "#c9a227";
const MIN_FIT = 0.72;

export interface CardHandle {
  node: HTMLDivElement | null;
}

function paragraphs(text: string) {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

function lines(text: string) {
  return text
    .split("\n")
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
}

function Icon({ d, size, color }: { d: string; size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}
const ICONS = {
  date: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  time: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
  venue: "M12 22s-8-6.5-8-12a8 8 0 0 1 16 0c0 5.5-8 12-8 12zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
};

export const AnnouncementCard = forwardRef<CardHandle, { content: AnnouncementContent; format: CardFormatId; onOverflow?: (overflowing: boolean) => void }>(
  function AnnouncementCard({ content: c, format, onOverflow }, ref) {
    const root = useRef<HTMLDivElement>(null);
    const body = useRef<HTMLDivElement>(null);
    useImperativeHandle(ref, () => ({
      get node() {
        return root.current;
      },
    }));

    const { width: W, height: H } = CARD_FORMATS[format];
    const a = ACCENTS[c.accent] ?? ACCENTS.maroon;
    // Base scale: everything is designed for a 1080 px wide card. Square cards are shorter, so a little tighter.
    const s = (W / 1080) * (format === "square" ? 0.9 : 1);
    const px = (n: number) => `${Math.round(n * s * 10) / 10}px`;
    const fs = (n: number) => `calc(${px(n)} * var(--fit, 1))`;

    // Shrink text until the content area stops overflowing. Runs synchronously before paint.
    useLayoutEffect(() => {
      const el = root.current;
      const box = body.current;
      if (!el || !box) return;
      let fit = 1;
      el.style.setProperty("--fit", "1");
      while (box.scrollHeight > box.clientHeight + 1 && fit > MIN_FIT) {
        fit = Math.max(MIN_FIT, fit - 0.03);
        el.style.setProperty("--fit", fit.toFixed(2));
      }
      onOverflow?.(box.scrollHeight > box.clientHeight + 1);
    });

    const paras = paragraphs(c.body);
    const bullets = lines(c.bullets);
    const details = (
      [
        ["date", "Date", c.date],
        ["time", "Time", c.time],
        ["venue", "Venue", c.venue],
      ] as const
    ).filter(([, , v]) => v.trim());

    const label: CSSProperties = { fontSize: fs(15), fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", color: a.main };

    return (
      <div
        ref={root}
        style={{
          position: "relative",
          width: W,
          height: H,
          overflow: "hidden",
          background: "#ffffff",
          color: "#1d1d1f",
          fontFamily: "var(--font-inter), ui-sans-serif, system-ui, sans-serif",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Header band */}
        <div
          style={{
            position: "relative",
            flex: "none",
            background: `linear-gradient(135deg, ${a.main} 0%, ${a.dark} 100%)`,
            padding: `${px(34)} ${px(64)}`,
            display: "flex",
            alignItems: "center",
            gap: px(22),
            color: "#fff",
          }}
        >
          <div style={{ width: px(84), height: px(84), borderRadius: "50%", background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flex: "none", overflow: "hidden", boxShadow: "0 0 0 3px rgba(255,255,255,0.25)" }}>
            <img src="/brand/eksu-crest-192.png" alt="" width={192} height={192} style={{ width: px(58), height: px(58), objectFit: "contain" }} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontFamily: "var(--font-barlow), var(--font-inter), sans-serif", fontWeight: 800, fontSize: px(38), letterSpacing: "0.06em", lineHeight: 1, textTransform: "uppercase" }}>EKSU Sports Hub</div>
            <div style={{ marginTop: px(6), fontSize: px(17), fontWeight: 500, opacity: 0.85, letterSpacing: "0.02em" }}>Ekiti State University, Ado-Ekiti</div>
          </div>
          {c.kicker.trim() && (
            <div style={{ flex: "none", border: "1.5px solid rgba(255,255,255,0.7)", borderRadius: 999, padding: `${px(9)} ${px(20)}`, fontSize: px(15), fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", maxWidth: px(380), textAlign: "center" }}>
              {c.kicker}
            </div>
          )}
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: px(7), background: GOLD }} />
        </div>

        {/* Watermark: the EKSU crest, centred and faint behind the text */}
        <img
          src="/brand/app-icon-512.png"
          alt=""
          width={512}
          height={512}
          style={{ position: "absolute", left: "50%", top: "54%", width: W * 0.62, height: W * 0.62, transform: "translate(-50%, -50%)", opacity: 0.07, mixBlendMode: "multiply", pointerEvents: "none", userSelect: "none" }}
        />

        {/* Content */}
        <div ref={body} style={{ position: "relative", flex: 1, minHeight: 0, overflow: "hidden", padding: `${px(56)} ${px(72)} ${px(28)}`, display: "flex", flexDirection: "column" }}>
          <h1 style={{ margin: 0, fontFamily: "var(--font-barlow), var(--font-inter), sans-serif", fontWeight: 800, fontSize: fs(c.title.length > 60 ? 70 : 86), lineHeight: 1.0, letterSpacing: "0.005em", textTransform: "uppercase", color: a.dark, overflowWrap: "anywhere" }}>
            {c.title || "Untitled"}
          </h1>
          <div style={{ marginTop: px(20), width: px(96), height: px(7), background: GOLD, borderRadius: 2, flex: "none" }} />
          {c.subtitle.trim() && <p style={{ margin: `${px(24)} 0 0`, fontSize: fs(31), lineHeight: 1.35, fontWeight: 600, color: "#2a2a2e", overflowWrap: "anywhere" }}>{c.subtitle}</p>}

          {paras.map((p, i) => (
            <p key={i} style={{ margin: `${px(i === 0 ? 26 : 16)} 0 0`, fontSize: fs(26), lineHeight: 1.55, color: "#303036", whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
              {p}
            </p>
          ))}

          {bullets.length > 0 && (
            <ul style={{ margin: `${px(22)} 0 0`, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: px(12) }}>
              {bullets.map((b, i) => (
                <li key={i} style={{ display: "flex", gap: px(16), alignItems: "flex-start", fontSize: fs(25), lineHeight: 1.45, color: "#303036", overflowWrap: "anywhere" }}>
                  <span style={{ flex: "none", width: px(11), height: px(11), marginTop: `calc(${px(25)} * var(--fit, 1) * 0.5)`, background: GOLD, transform: "rotate(45deg)" }} />
                  <span style={{ minWidth: 0 }}>{b}</span>
                </li>
              ))}
            </ul>
          )}

          {details.length > 0 && (
            <div style={{ marginTop: px(30), display: "grid", gridTemplateColumns: `repeat(${details.length}, minmax(0, 1fr))`, background: a.tint, borderLeft: `${px(7)} solid ${a.main}`, borderRadius: px(10), flex: "none" }}>
              {details.map(([key, name, value], i) => (
                <div key={key} style={{ padding: `${px(20)} ${px(24)}`, borderLeft: i ? "1px solid rgba(0,0,0,0.08)" : undefined, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: px(8), ...label }}>
                    <Icon d={ICONS[key]} size={Math.round(18 * s)} color={a.main} />
                    {name}
                  </div>
                  <div style={{ marginTop: px(8), fontSize: fs(25), fontWeight: 700, lineHeight: 1.3, color: "#1d1d1f", overflowWrap: "anywhere" }}>{value}</div>
                </div>
              ))}
            </div>
          )}

          {c.cta.trim() && (
            <div style={{ marginTop: px(30), alignSelf: "flex-start", background: a.main, color: "#fff", borderRadius: 999, padding: `${px(16)} ${px(34)}`, fontSize: fs(24), fontWeight: 800, letterSpacing: "0.02em", flex: "none" }}>{c.cta}</div>
          )}
        </div>

        {/* Sign-off */}
        {(c.issuedBy.trim() || c.issuedRole.trim() || c.contact.trim()) && (
          <div style={{ position: "relative", flex: "none", margin: `0 ${px(72)}`, padding: `${px(22)} 0 ${px(26)}`, borderTop: "1.5px solid rgba(0,0,0,0.12)", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: px(24) }}>
            <Signed s={px} label={label}>
              {c.issuedBy.trim() && <div style={{ fontSize: px(27), fontWeight: 800, color: "#1d1d1f", lineHeight: 1.2 }}>{c.issuedBy}</div>}
              {c.issuedRole.trim() && <div style={{ marginTop: px(4), fontSize: px(20), color: "#5b5b63", lineHeight: 1.3 }}>{c.issuedRole}</div>}
            </Signed>
            {c.contact.trim() && <div style={{ fontSize: px(19), color: "#3a3a40", textAlign: "right", maxWidth: "48%", lineHeight: 1.4, overflowWrap: "anywhere" }}>{c.contact}</div>}
          </div>
        )}

        {/* Footer */}
        <div style={{ position: "relative", flex: "none", background: a.dark, color: "rgba(255,255,255,0.92)", padding: `${px(18)} ${px(72)}`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: px(24), fontSize: px(17) }}>
          <span style={{ minWidth: 0, overflowWrap: "anywhere", lineHeight: 1.35 }}>{c.footer.trim() || "Official communication"}</span>
          <span style={{ flex: "none", fontWeight: 700, letterSpacing: "0.04em", color: GOLD }}>eksusportshub.com.ng</span>
        </div>
      </div>
    );
  },
);

function Signed({ children, s, label }: { children: ReactNode; s: (n: number) => string; label: CSSProperties }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ ...label, fontSize: s(14), marginBottom: s(8) }}>Issued by</div>
      {children}
    </div>
  );
}
