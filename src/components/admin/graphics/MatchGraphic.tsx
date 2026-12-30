"use client";

/* eslint-disable @next/next/no-img-element -- plain <img> with inlined data, so the PNG export is exact */
import type { ReactNode } from "react";
import {
  competitionLine, dateParts, GOLD, graphicScorers, panelColour, SIZES, THEMES, winnerSide, type GraphicMatch, type GraphicOptions,
} from "@/lib/graphics/match-graphic";
import { type Assets, BODY, Brand, caps, col, Crest, Name, Pitch } from "./parts";

/*
 * The five designs, drawn at the real export size with inline styles only, so
 * the preview and the PNG are the same picture. Everything about the match
 * comes from `match`; the options only choose what to show.
 */

type Props = { match: GraphicMatch; options: GraphicOptions; crests: Assets };
type Side = "home" | "away";

/** Heading and the optional subtitle. */
function Heading({ o, size, width, color = "#fff", accent = GOLD, align = "center" }: { o: GraphicOptions; size: number; width: number; color?: string; accent?: string; align?: "center" | "left" }) {
  return (
    <div style={{ width, textAlign: align }}>
      {o.heading && <Name text={o.heading} width={width} max={size} lines={1} color={color} align={align} />}
      {o.subtitle && <div style={{ marginTop: size * 0.12, fontFamily: BODY, fontWeight: 600, fontSize: 32, lineHeight: 1.25, color: accent }}>{o.subtitle}</div>}
    </div>
  );
}

function Competition({ match, o, color = GOLD, width, max = 40, align = "center" }: { match: GraphicMatch; o: GraphicOptions; color?: string; width: number; max?: number; align?: "center" | "left" | "right" }) {
  if (!o.showCompetition) return null;
  const c = competitionLine(match.facts);
  return <Name text={c.round ? `${c.name} · ${c.round}` : c.name} width={width} max={max} min={24} lines={2} color={color} align={align} />;
}

const whenLine = (match: GraphicMatch, o: GraphicOptions) => [o.showDate ? match.facts.date : "", o.showVenue ? (match.facts.venue ?? "") : ""].filter(Boolean);

function Scorers({ lines, align, size = 27, color = "rgba(255,255,255,0.86)" }: { lines: string[]; align: "left" | "right" | "center"; size?: number; color?: string }) {
  return (
    <div style={{ fontFamily: BODY, fontWeight: 500, fontSize: size, lineHeight: 1.4, color, textAlign: align }}>
      {lines.map((l) => (
        <div key={l}>{l.replace(/ (?=\(|\d)/g, "\u00a0")}</div>
      ))}
    </div>
  );
}

/* ---------------------------- A: matchday ---------------------------- */

function Matchday({ match, options: o, crests }: Props) {
  const { width: W, height: H } = SIZES[o.size];
  const t = THEMES[o.theme];
  const top = o.size === "square" ? 262 : o.size === "story" ? 520 : 356;
  const foot = o.size === "square" ? 236 : o.size === "story" ? 460 : 300;
  const mid = H - top - foot;
  const lean = 90;
  const d = dateParts(match.facts);
  const cells = [o.showDate && ["Date", `${d.weekday.slice(0, 3)} ${d.day} ${d.month.slice(0, 3)}`], o.showDate && ["Kick-off", d.time], o.showVenue && match.facts.venue && ["Venue", match.facts.venue]].filter(Boolean) as string[][];
  const crest = o.size === "square" ? 232 : 290;
  const side = (s: Side) => (
    <div style={{ ...col, position: "absolute", top: 0, bottom: 0, justifyContent: "center", width: 430, [s === "home" ? "left" : "right"]: 34, gap: 30 }}>
      <Crest team={match[s]} crests={crests} size={crest} />
      <div style={{ height: 124, display: "flex", alignItems: "flex-start" }}>
        <Name text={match[s].name} width={400} max={62} lines={3} min={34} />
      </div>
    </div>
  );
  return (
    <div style={{ position: "absolute", inset: 0, background: t.deep }}>
      <Pitch w={W} h={H} color="#fff" opacity={0.05} />
      <div style={{ ...col, position: "absolute", top: 0, left: 0, right: 0, height: top, justifyContent: "center", gap: o.size === "square" ? 12 : 22, paddingTop: o.size === "story" ? 120 : 0, boxSizing: "border-box" }}>
        <Competition match={match} o={o} width={920} />
        <Heading o={o} size={o.size === "square" ? 132 : 178} width={960} />
      </div>
      <div style={{ position: "absolute", top, left: 0, right: 0, height: mid }}>
        <svg width={W} height={mid} viewBox={`0 0 ${W} ${mid}`} style={{ position: "absolute", inset: 0 }}>
          <path d={`M0 0H${W / 2 + lean}L${W / 2 - lean} ${mid}H0Z`} fill={panelColour(match.home.primary, t.deep)} />
          <path d={`M${W / 2 + lean} 0H${W}V${mid}H${W / 2 - lean}Z`} fill={panelColour(match.away.primary, t.deep)} />
          <path d={`M${W / 2 + lean} 0L${W / 2 - lean} ${mid}`} stroke={GOLD} strokeWidth="7" />
          <path d={`M0 0H${W}M0 ${mid}H${W}`} stroke={GOLD} strokeWidth="7" />
        </svg>
        {side("home")}
        {side("away")}
        <div style={{ position: "absolute", left: W / 2 - 58, top: mid / 2 - 58, width: 116, height: 116, borderRadius: "50%", background: t.deep, border: `6px solid ${GOLD}`, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ ...caps, fontSize: 54, color: "#fff" }}>VS</span>
        </div>
      </div>
      <div style={{ ...col, position: "absolute", bottom: 0, left: 0, right: 0, height: foot, justifyContent: "center", gap: o.size === "square" ? 22 : 34, paddingBottom: o.size === "story" ? 110 : 0, boxSizing: "border-box" }}>
        {cells.length > 0 && (
          <div style={{ display: "flex", width: 1000, justifyContent: "center" }}>
            {cells.map(([k, v], i) => (
              <div key={k} style={{ ...col, flex: k === "Venue" ? 1.3 : 1, gap: 10, borderLeft: i ? "2px solid rgba(255,255,255,0.22)" : "none" }}>
                <span style={{ fontFamily: BODY, fontWeight: 700, fontSize: 21, letterSpacing: "0.12em", textTransform: "uppercase", color: GOLD }}>{k}</span>
                <Name text={v} width={(1000 * (k === "Venue" ? 1.3 : 1)) / (cells.length === 3 ? 3.3 : cells.length) - 40} max={50} min={27} />
              </div>
            ))}
          </div>
        )}
        <Brand crests={crests} />
      </div>
    </div>
  );
}

/* ---------------------------- B: full time ---------------------------- */

function FullTime({ match, options: o, crests }: Props) {
  const t = THEMES[o.theme];
  const m = match.facts;
  const win = winnerSide(m);
  const scorers = o.showScorers ? graphicScorers(m, o.size === "square" ? 3 : 4) : { home: [], away: [] };
  const square = o.size === "square";
  const row = (s: Side) => (
    <div style={{ display: "flex", alignItems: "stretch", background: "rgba(255,255,255,0.055)", borderLeft: `12px solid ${match[s].primary}`, minHeight: square ? 230 : o.size === "story" ? 400 : 300 }}>
      <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 32, padding: square ? "18px 24px 18px 30px" : "28px 24px 28px 36px" }}>
        <Crest team={match[s]} crests={crests} size={square ? 150 : o.size === "story" ? 204 : 178} />
        <div style={{ flex: 1 }}>
          <Name text={match[s].name} width={square ? 498 : o.size === "story" ? 440 : 466} max={76} lines={2} min={38} align="left" color={win && win !== s ? "rgba(255,255,255,0.74)" : "#fff"} />
          {scorers[s].length > 0 && (
            <div style={{ marginTop: 14 }}>
              <Scorers lines={scorers[s]} align="left" size={square ? 24 : 28} />
            </div>
          )}
        </div>
      </div>
      <div style={{ width: 210, flex: "none", display: "flex", alignItems: "center", justifyContent: "center", background: win === s ? GOLD : t.lift }}>
        <span style={{ ...caps, fontSize: (square ? 200 : 236) * (m.score![s] > 9 ? 0.82 : 1), color: win === s ? t.deep : "#fff" }}>{m.score![s]}</span>
      </div>
    </div>
  );
  return (
    <div style={{ position: "absolute", inset: 0, background: `linear-gradient(180deg, ${t.base}, ${t.deep})` }}>
      <Pitch w={SIZES[o.size].width} h={SIZES[o.size].height} color="#fff" opacity={0.06} />
      <div style={{ position: "absolute", inset: o.size === "story" ? "210px 60px 190px" : square ? "50px 60px" : "72px 60px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div>
          <div style={{ width: 120, height: 10, background: GOLD, marginBottom: square ? 20 : 30 }} />
          <Heading o={{ ...o, heading: m.walkover ? "Walkover" : o.heading }} size={square ? 128 : 172} width={960} align="left" />
          <div style={{ marginTop: square ? 12 : 20 }}>
            <Competition match={match} o={o} width={960} align="left" color="rgba(255,255,255,0.86)" />
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {row("home")}
          {row("away")}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 30 }}>
          <Brand crests={crests} />
          <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 24, lineHeight: 1.4, color: "rgba(255,255,255,0.86)", textAlign: "right" }}>
            {whenLine(match, o).map((l) => (
              <div key={l}>{l}</div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------- C: half-time ---------------------------- */

function HalfTime({ match, options: o, crests }: Props) {
  const { width: W, height: H } = SIZES[o.size];
  const t = THEMES[o.theme];
  const ht = match.facts.halfTime!;
  const r = o.size === "square" ? 200 : 232;
  const cy = o.size === "square" ? H * 0.5 : H * 0.49;
  const team = (s: Side) => (
    <div style={{ ...col, position: "absolute", top: cy - 150, width: 270, [s === "home" ? "left" : "right"]: 20, gap: 24 }}>
      <Crest team={match[s]} crests={crests} size={210} />
      <Name text={match[s].name} width={262} max={48} lines={3} min={28} />
    </div>
  );
  return (
    <div style={{ position: "absolute", inset: 0, background: t.base }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }} fill="none">
        <path d={`M0 ${cy - r - 78}H${W}M0 ${cy + r + 78}H${W}`} stroke="#fff" strokeOpacity="0.14" strokeWidth="4" />
        <rect y={cy - r - 78} width={W} height={r * 2 + 156} fill={t.lift} fillOpacity="0.45" />
        <path d={`M${W / 2} ${cy - r - 78}V${cy + r + 78}`} stroke="#fff" strokeOpacity="0.24" strokeWidth="4" />
        <circle cx={W / 2} cy={cy} r={r + 34} stroke="#fff" strokeOpacity="0.2" strokeWidth="4" />
        <circle cx={W / 2} cy={cy} r={r} fill={t.deep} stroke={GOLD} strokeWidth="10" />
      </svg>
      <div style={{ ...col, position: "absolute", left: 0, right: 0, top: o.size === "story" ? 300 : square(o) ? 54 : 104 }}>
        <Heading o={o} size={square(o) ? 124 : 168} width={900} />
      </div>
      {team("home")}
      {team("away")}
      <div style={{ position: "absolute", left: W / 2 - r, top: cy - r, width: r * 2, height: r * 2, display: "flex", alignItems: "center", justifyContent: "center", gap: 20 }}>
        <span style={{ ...caps, fontSize: ht.home > 9 || ht.away > 9 ? 140 : 210, color: "#fff" }}>{ht.home}</span>
        <span style={{ width: 34, height: 12, background: GOLD }} />
        <span style={{ ...caps, fontSize: ht.home > 9 || ht.away > 9 ? 140 : 210, color: "#fff" }}>{ht.away}</span>
      </div>
      <div style={{ ...col, position: "absolute", left: 0, right: 0, bottom: o.size === "story" ? 210 : square(o) ? 48 : 84, gap: 24 }}>
        <div style={{ ...col, gap: 14 }}>
          <Competition match={match} o={o} width={860} />
          {whenLine(match, o).length > 0 && <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 25, color: "rgba(255,255,255,0.86)" }}>{whenLine(match, o).join(" · ")}</div>}
        </div>
        <Brand crests={crests} />
      </div>
    </div>
  );
}
const square = (o: GraphicOptions) => o.size === "square";

/* ------------------------- D: upcoming fixture ------------------------- */

function Fixture({ match, options: o, crests }: Props) {
  const { width: W, height: H } = SIZES[o.size];
  const t = THEMES[o.theme];
  const d = dateParts(match.facts);
  const sq = square(o);
  const story = o.size === "story";
  const dark = "#6f5312";
  const team = (s: Side) => (
    <div style={{ display: "flex", alignItems: "center", gap: 34 }}>
      <Crest team={match[s]} crests={crests} size={sq ? 130 : story ? 230 : 180} />
      <Name text={match[s].name} width={sq ? 760 : story ? 650 : 720} max={sq ? 80 : 96} lines={2} min={44} align="left" color={t.base} />
    </div>
  );
  return (
    <div style={{ position: "absolute", inset: 0, background: "#f6f3ec" }}>
      <Pitch w={W} h={H} color={t.base} opacity={0.07} />
      <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 22, background: t.base }} />
      <div style={{ position: "absolute", inset: story ? "210px 70px 200px 92px" : sq ? "50px 60px 48px 82px" : "80px 70px 72px 92px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div>
          <Heading o={o} size={sq ? 104 : 150} width={900} align="left" color={t.base} accent={dark} />
          <div style={{ marginTop: 16 }}>
            <Competition match={match} o={o} width={900} align="left" color={dark} max={42} />
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: sq ? 14 : story ? 44 : 24 }}>
          {team("home")}
          <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
            <span style={{ ...caps, width: sq ? 130 : story ? 230 : 180, textAlign: "center", fontSize: 46, color: dark }}>v</span>
            <span style={{ flex: 1, height: 3, background: t.base, opacity: 0.18 }} />
          </div>
          {team("away")}
        </div>
        {(o.showDate || (o.showVenue && match.facts.venue)) && (
          <div style={{ display: "flex", alignItems: "stretch", background: t.base, color: "#fff" }}>
            {o.showDate && (
              <div style={{ ...caps, width: 210, flex: "none", background: GOLD, color: t.deep, display: "flex", alignItems: "center", justifyContent: "center", fontSize: sq ? 150 : 190, padding: "8px 0 14px" }}>{d.day}</div>
            )}
            <div style={{ flex: 1, padding: sq ? "18px 32px" : "26px 36px", display: "flex", flexDirection: "column", justifyContent: "center", gap: 12 }}>
              {o.showDate && <Name text={`${d.weekday} · ${d.month} ${d.year}`} width={630} max={50} lines={1} align="left" />}
              {o.showDate && <Name text={`Kick-off ${d.time}`} width={630} max={60} lines={1} align="left" color={GOLD} />}
              {o.showVenue && match.facts.venue && <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 28, lineHeight: 1.3 }}>{match.facts.venue}</div>}
            </div>
          </div>
        )}
        <Brand crests={crests} color={t.base} accent={dark} />
      </div>
    </div>
  );
}

/* ---------------------------- E: premium ---------------------------- */

function Premium({ match, options: o, crests }: Props) {
  const { width: W, height: H } = SIZES[o.size];
  const t = THEMES[o.theme];
  const m = match.facts;
  const win = winnerSide(m);
  const sq = square(o);
  const scorers = o.showScorers ? graphicScorers(m, sq ? 2 : 4) : { home: [], away: [] };
  const hero = win ? match[win] : null;
  const crest = (s: Side) => (sq ? (win === s ? 250 : 190) : win === s ? 330 : win ? 230 : 280);
  const inset = 34;
  const corner = (x: number, y: number, sx: number, sy: number) => <path key={`${x}${y}`} d={`M${x} ${y + 90 * sy}V${y}H${x + 90 * sx}`} stroke={GOLD} strokeWidth="10" />;
  const team = (s: Side) => (
    <div style={{ ...col, width: 440, gap: sq ? 14 : 26 }}>
      <div style={{ height: sq ? 250 : win ? 330 : 280, display: "flex", alignItems: "flex-end" }}>
        <Crest team={match[s]} crests={crests} size={crest(s)} />
      </div>
      <Name text={match[s].name} width={420} max={win === s ? 66 : 54} lines={2} min={32} color={win && win !== s ? "rgba(255,255,255,0.76)" : "#fff"} />
    </div>
  );
  return (
    <div style={{ position: "absolute", inset: 0, background: `radial-gradient(circle at 50% 42%, ${t.lift} 0%, ${t.base} 42%, ${t.deep} 100%)`, overflow: "hidden" }}>
      {hero?.crest && crests[hero.crest] && (
        <img src={crests[hero.crest]} alt="" style={{ position: "absolute", width: 1000, height: 1000, left: (W - 1000) / 2, top: (H - 1000) / 2, objectFit: "contain", opacity: 0.05 }} />
      )}
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }} fill="none">
        <rect x={inset} y={inset} width={W - inset * 2} height={H - inset * 2} stroke={GOLD} strokeOpacity="0.55" strokeWidth="2" />
        {[corner(inset, inset, 1, 1), corner(W - inset, inset, -1, 1), corner(inset, H - inset, 1, -1), corner(W - inset, H - inset, -1, -1)]}
      </svg>
      <div style={{ ...col, position: "absolute", inset: o.size === "story" ? "230px 70px 220px" : sq ? "62px 70px 58px" : "100px 70px 90px", justifyContent: "space-between" }}>
        <div style={{ ...col, gap: sq ? 10 : 20 }}>
          <Competition match={match} o={o} width={860} max={38} color="#fff" />
          <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
            <span style={{ width: 90, height: 3, background: GOLD }} />
            <span style={{ ...caps, fontSize: sq ? 50 : 62, letterSpacing: "0.12em", color: GOLD, whiteSpace: "nowrap" }}>{m.walkover ? "Walkover" : o.heading}</span>
            <span style={{ width: 90, height: 3, background: GOLD }} />
          </div>
          {o.subtitle && <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 28, color: "rgba(255,255,255,0.86)" }}>{o.subtitle}</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "center", gap: 20 }}>
          {team("home")}
          {team("away")}
        </div>
        <div style={{ ...col, width: "100%", gap: sq ? 8 : 20 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 44 }}>
            {(["home", "away"] as const).flatMap((s, i) => [
              ...(i ? [<span key="dash" style={{ width: 56, height: 14, background: GOLD }} />] : []),
              <span key={s} style={{ ...caps, fontSize: sq ? 210 : 330, lineHeight: 0.82, color: win && win !== s ? "rgba(255,255,255,0.76)" : "#fff" }}>{m.score![s]}</span>,
            ])}
          </div>
          {(scorers.home.length > 0 || scorers.away.length > 0) && (
            <div style={{ display: "flex", width: 900, gap: 60, marginTop: 14 }}>
              <div style={{ flex: 1 }}><Scorers lines={scorers.home} align="right" size={sq ? 23 : 27} /></div>
              <div style={{ flex: 1 }}><Scorers lines={scorers.away} align="left" size={sq ? 23 : 27} /></div>
            </div>
          )}
        </div>
        <div style={{ ...col, gap: 20 }}>
          {whenLine(match, o).length > 0 && <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 25, color: "rgba(255,255,255,0.86)" }}>{whenLine(match, o).join(" · ")}</div>}
          <Brand crests={crests} size={sq ? 0.85 : 1} />
        </div>
      </div>
    </div>
  );
}

const DESIGNS: Record<GraphicOptions["template"], (p: Props) => ReactNode> = { matchday: Matchday, fulltime: FullTime, halftime: HalfTime, fixture: Fixture, premium: Premium };

export function MatchGraphic(props: Props) {
  const Design = DESIGNS[props.options.template];
  return <Design {...props} />;
}
