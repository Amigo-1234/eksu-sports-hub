"use client";

import type { ReactNode } from "react";
import { competitionLine, dateParts, fitText, GOLD, panelColour, SIZES, textWidth, THEMES } from "@/lib/graphics/match-graphic";
import { LINE_LABEL, lineupGroups, placeStarters, playerText, startingTitle, type Arrangement, type GraphicLineup, type LineupPlayer, type LineupTemplateId } from "@/lib/graphics/records";
import { type Assets, BODY, Brand, caps, col, Crest, Name, Photo, Pitch } from "./parts";
import type { Base } from "./StudioShell";

export interface LineupOptions extends Base {
  template: LineupTemplateId;
  showCompetition: boolean;
  showDate: boolean;
  showSubs: boolean;
  arrangement: Arrangement | null;
  /** Approved photos chosen on this device, by place in the starting list. */
  photos: Record<number, string>;
}
type Props = { lineup: GraphicLineup; options: LineupOptions; crests: Assets };

const soft = "rgba(255,255,255,0.86)";
/** Width of a name as it will be drawn, so its background is no wider. */
const plate = (text: string, width: number, max: number, min: number, lines: number) => {
  const f = fitText(text, { width, max, min, lines });
  return Math.min(width, Math.ceil(f.size * Math.max(...f.lines.map(textWidth))) + 8);
};
const competition = (l: GraphicLineup) => {
  const c = competitionLine(l.facts);
  return c.round ? `${c.name} · ${c.round}` : c.name;
};
const when = (l: GraphicLineup) => {
  const d = dateParts(l.facts);
  return `${d.weekday.slice(0, 3)} ${d.day} ${d.month} · ${d.time}`;
};
const Captain = ({ size }: { size: number }) => (
  <span style={{ ...caps, display: "inline-flex", alignItems: "center", justifyContent: "center", width: size, height: size, borderRadius: "50%", background: GOLD, color: "#0b0f19", fontSize: size * 0.66, flex: "none" }}>C</span>
);
/** Every substitute, in the largest type that fits the space. */
const Subs = ({ l, width, height, color = soft, accent = GOLD }: { l: GraphicLineup; width: number; height: number; color?: string; accent?: string }) => {
  const text = l.subs.map((p) => `${p.number ?? ""} ${playerText(p)}`.trim()).join(", ");
  // 0.6 em a letter, and one letter in ten lost where a line breaks.
  const fits = (s: number) => Math.ceil(((text.length + 12) * 1.1 * 0.6 * s) / width) * s * 1.35 <= height;
  const size = [24, 22, 20, 18, 16].find(fits) ?? 14;
  return (
    <div style={{ fontFamily: BODY, fontWeight: 500, fontSize: size, lineHeight: 1.35, color }}>
      <span style={{ fontWeight: 700, color: accent }}>Substitutes </span>
      {text}
    </div>
  );
};
/** "v Opponent" with its crest. */
const Versus = ({ l, crests, size, width, align = "left" }: { l: GraphicLineup; crests: Assets; size: number; width: number; align?: "left" | "center" | "right" }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 14, justifyContent: align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start" }}>
    <span style={{ ...caps, fontSize: size * 0.7, color: GOLD }}>v</span>
    <Crest team={l.opponent} crests={crests} size={size * 1.5} />
    <Name text={l.opponent.name} width={plate(l.opponent.name, width, size, 18, 3)} max={size} min={18} lines={3} align="left" />
  </div>
);

/* ---------------------------- A: formation ---------------------------- */

function Formation({ lineup: l, options: o, crests }: Props) {
  const { width: W, height: H } = SIZES[o.size];
  const t = THEMES[o.theme];
  const sq = o.size === "square";
  const story = o.size === "story";
  const spots = placeStarters(l, o.arrangement);
  const top = sq ? 214 : story ? 520 : 300;
  const foot = sq ? 96 : story ? 270 : 122;
  const pw = sq ? 1000 : 980;
  const ph = H - top - foot;
  const disc = sq ? 58 : 74;
  const kit = panelColour(l.team.primary, t.deep);
  const line = { fill: "none", stroke: "#fff", strokeOpacity: 0.26, strokeWidth: 4 };
  return (
    <div style={{ position: "absolute", inset: 0, background: `linear-gradient(180deg, ${t.base}, ${t.deep})` }}>
      <div style={{ position: "absolute", left: 50, right: 50, top: story ? 210 : sq ? 24 : 36, height: top - (story ? 226 : sq ? 40 : 56), display: "flex", alignItems: "center", gap: 28 }}>
        <Crest team={l.team} crests={crests} size={sq ? 150 : 196} />
        <div style={{ flex: 1 }}>
          <Name text={startingTitle(l.starters.length)} width={sq ? 460 : 470} max={sq ? 78 : 104} lines={1} align="left" />
          <div style={{ marginTop: 8 }}>
            <Name text={l.team.name} width={sq ? 460 : 470} max={sq ? 40 : 50} min={26} lines={2} align="left" color={GOLD} />
          </div>
          {o.subtitle && <div style={{ marginTop: 8, fontFamily: BODY, fontWeight: 600, fontSize: 24, color: soft }}>{o.subtitle}</div>}
        </div>
        <div style={{ width: 290, flex: "none", display: "flex", flexDirection: "column", gap: 12 }}>
          <Versus l={l} crests={crests} size={36} width={196} />
          {l.formation && <Name text={l.formation} width={290} max={52} lines={1} align="left" />}
        </div>
      </div>
      <div style={{ position: "absolute", left: (W - pw) / 2, top, width: pw, height: ph, overflow: "hidden", background: t.lift, borderRadius: 10 }}>
        <svg width={pw} height={ph} viewBox={`0 0 ${pw} ${ph}`} style={{ position: "absolute", inset: 0 }}>
          {Array.from({ length: 5 }, (_, i) => (
            <rect key={i} y={(i * 2 * ph) / 10} width={pw} height={ph / 10} fill="#fff" fillOpacity="0.035" />
          ))}
          <g {...line}>
            <rect x="16" y="16" width={pw - 32} height={ph - 32} />
            <path d={`M16 ${ph / 2}H${pw - 16}`} />
            <circle cx={pw / 2} cy={ph / 2} r={ph * 0.11} />
            {[0, 1].map((e) => (
              <g key={e}>
                <rect x={pw * 0.24} y={e ? ph * 0.85 - 16 : 16} width={pw * 0.52} height={ph * 0.15} />
                <rect x={pw * 0.37} y={e ? ph * 0.94 - 16 : 16} width={pw * 0.26} height={ph * 0.06} />
              </g>
            ))}
          </g>
        </svg>
        {spots?.map(({ player: p, x, y, width }, i) => {
          // Keeps the goalkeeper's name and the strikers inside the pitch.
          const cy = 0.035 * ph + (Math.min(96, Math.max(6, y)) / 100) * ph * 0.915;
          const w = Math.max(116, (width / 100) * pw);
          const cx = Math.min(pw - w / 2 - 6, Math.max(w / 2 + 6, (x / 100) * pw));
          return (
            <div key={i} style={{ ...col, position: "absolute", left: cx - w / 2, top: cy - disc / 2 - 12, width: w }}>
              <div style={{ position: "relative" }}>
                <div style={{ ...caps, width: disc, height: disc, borderRadius: "50%", background: p.goalkeeper ? GOLD : kit, color: p.goalkeeper ? "#0b0f19" : "#fff", border: "4px solid #fff", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", fontSize: disc * 0.54 }}>{p.number ?? "–"}</div>
                {p.captain && (
                  <div style={{ position: "absolute", right: -14, top: -6 }}>
                    <Captain size={sq ? 26 : 32} />
                  </div>
                )}
              </div>
              <div style={{ marginTop: 5, background: "rgba(4,8,18,0.72)", borderRadius: 6, padding: "4px 6px" }}>
                <Name text={playerText(p)} width={plate(playerText(p), w - 12, sq ? 27 : 32, 19, 2)} max={sq ? 27 : 32} min={19} lines={2} />
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 50, right: 50, bottom: story ? 170 : 0, height: story ? 100 : foot, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 30 }}>
        <Brand crests={crests} size={sq ? 0.85 : 1} />
        <div style={{ textAlign: "right" }}>
          {o.showCompetition && <Name text={competition(l)} width={540} max={30} min={20} lines={2} align="right" color={GOLD} />}
          {o.showDate && <div style={{ marginTop: 6, fontFamily: BODY, fontWeight: 600, fontSize: 23, color: soft }}>{when(l)}</div>}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ B: list ------------------------------ */

function List({ lineup: l, options: o, crests }: Props) {
  const { width: W, height: H } = SIZES[o.size];
  const t = THEMES[o.theme];
  const sq = o.size === "square";
  const story = o.size === "story";
  const groups = lineupGroups(l.starters);
  const side = 400;
  const padY = story ? 210 : sq ? 40 : 64;
  const subs = o.showSubs && !sq && l.subs.length > 0;
  const room = H - padY * 2 - (subs ? 150 : 0);
  const heads = groups?.length ?? 0;
  const row = Math.min(story ? 104 : 88, room / (l.starters.length + heads * 0.62));
  const width = W - side - 100;
  const item = (p: LineupPlayer) => {
    const src = o.photos[l.starters.indexOf(p)];
    return (
      <div key={l.starters.indexOf(p)} style={{ height: row, display: "flex", alignItems: "center", gap: 22, borderBottom: `2px solid ${t.base}1f`, boxSizing: "border-box" }}>
        <span style={{ ...caps, width: 76, flex: "none", textAlign: "right", fontSize: row * 0.66, color: "#7a5a12" }}>{p.number ?? "–"}</span>
        {src && <Photo src={src} size={row * 0.86} ring={t.base} />}
        <Name text={playerText(p)} width={width - 98 - (src ? row * 0.86 + 22 : 0) - (p.captain ? 60 : 0)} max={row * 0.58} min={24} lines={1} align="left" color={t.base} />
        {p.captain && <Captain size={row * 0.44} />}
      </div>
    );
  };
  return (
    <div style={{ position: "absolute", inset: 0, background: "#f6f3ec" }}>
      <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: side, background: `linear-gradient(200deg, ${panelColour(l.team.primary, t.deep)}, ${t.deep})`, overflow: "hidden" }}>
        <Pitch w={side} h={H} color="#fff" opacity={0.08} />
      </div>
      <div style={{ position: "absolute", left: side, top: 0, bottom: 0, width: 10, background: GOLD }} />
      <div style={{ ...col, position: "absolute", left: 30, width: side - 60, top: padY, bottom: padY, justifyContent: "space-between" }}>
        <div style={{ ...col, gap: 24 }}>
          <Crest team={l.team} crests={crests} size={sq ? 230 : 290} />
          <Name text={startingTitle(l.starters.length)} width={side - 60} max={88} lines={2} />
          <Name text={l.team.name} width={side - 60} max={50} min={26} lines={3} color={GOLD} />
          {o.subtitle && <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 25, lineHeight: 1.3, color: soft, textAlign: "center" }}>{o.subtitle}</div>}
        </div>
        <div style={{ ...col, gap: 22 }}>
          <Versus l={l} crests={crests} size={38} width={210} align="center" />
          {o.showCompetition && <Name text={competition(l)} width={side - 60} max={30} min={20} lines={3} />}
          {o.showDate && <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 23, color: soft }}>{when(l)}</div>}
          <Brand crests={crests} size={0.8} />
        </div>
      </div>
      <div style={{ position: "absolute", left: side + 50, width, top: padY, bottom: padY, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        {groups
          ? groups.map((g) => (
              <div key={g.line}>
                <div style={{ height: row * 0.62, display: "flex", alignItems: "flex-end", paddingBottom: 6, boxSizing: "border-box" }}>
                  <span style={{ fontFamily: BODY, fontWeight: 700, fontSize: Math.min(22, row * 0.3), letterSpacing: "0.1em", textTransform: "uppercase", color: "#7a5a12" }}>{g.players.length === 1 ? LINE_LABEL[g.line].replace(/s$/, "") : LINE_LABEL[g.line]}</span>
                </div>
                {g.players.map(item)}
              </div>
            ))
          : l.starters.map(item)}
        {subs && (
          <div style={{ marginTop: 26 }}>
            <Subs l={l} width={width} height={130} color={t.base} accent="#7a5a12" />
          </div>
        )}
      </div>
    </div>
  );
}

/* ----------------------------- C: premium ----------------------------- */

function Premium({ lineup: l, options: o, crests }: Props) {
  const { width: W, height: H } = SIZES[o.size];
  const t = THEMES[o.theme];
  const sq = o.size === "square";
  const story = o.size === "story";
  const team = panelColour(l.team.primary, t.deep);
  const keeper = l.starters.filter((p) => p.goalkeeper);
  const others = l.starters.filter((p) => !p.goalkeeper);
  const cells = [...keeper, ...others];
  const lone = cells.length % 2 === 1;
  const rows = Math.ceil((cells.length + (lone ? 1 : 0)) / 2);
  const padY = story ? 200 : sq ? 44 : 66;
  const head = sq ? 250 : story ? 420 : 318;
  const foot = sq ? 112 : 128;
  const subs = o.showSubs && !sq && l.subs.length > 0;
  const gap = sq ? 10 : 14;
  const room = H - padY * 2 - head - foot - (subs ? 120 : 0);
  const h = Math.min(story ? 150 : 128, (room - gap * (rows - 1)) / rows);
  const card = (p: LineupPlayer, wide: boolean) => {
    const i = l.starters.indexOf(p);
    const w = wide ? 960 : 473;
    const src = o.photos[i];
    const lead = src ? h * 0.76 + 18 : 0;
    return (
      <div key={i} style={{ width: w, height: h, display: "flex", alignItems: "center", gap: 18, background: `linear-gradient(90deg, ${wide ? GOLD : team} 0px, ${wide ? GOLD : team} ${h}px, rgba(255,255,255,0.08) ${h}px, rgba(255,255,255,0.03) 100%)`, boxSizing: "border-box", paddingRight: 16 }}>
        <span style={{ ...caps, width: h, flex: "none", textAlign: "center", fontSize: h * 0.68, color: wide ? t.deep : "#fff" }}>{p.number ?? "–"}</span>
        {src && <Photo src={src} size={h * 0.76} />}
        <Name text={playerText(p)} width={w - h - 34 - lead - (p.captain ? h * 0.36 + 18 : 0)} max={h * 0.46} min={18} lines={2} align="left" />
        {p.captain && <Captain size={h * 0.36} />}
      </div>
    );
  };
  return (
    <div style={{ position: "absolute", inset: 0, background: t.deep, overflow: "hidden" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
        <path d={`M${W * 0.52} 0H${W}V${H * 0.5}Z`} fill={team} fillOpacity="0.75" />
        <path d={`M${W * 0.52} 0L${W} ${H * 0.5}`} stroke={GOLD} strokeWidth="5" />
        {Array.from({ length: 14 }, (_, i) => (
          <path key={i} d={`M${-200 + i * 110} ${H}L${200 + i * 110} ${H * 0.62}`} stroke="#fff" strokeOpacity="0.035" strokeWidth="26" />
        ))}
      </svg>
      <div style={{ position: "absolute", left: 60, right: 60, top: padY, height: head, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ width: 620 }}>
          {o.showCompetition && <Name text={competition(l)} width={560} max={32} min={22} lines={2} align="left" color={GOLD} />}
          <div style={{ marginTop: 14 }}>
            <Name text={startingTitle(l.starters.length)} width={620} max={sq ? 106 : 158} lines={1} align="left" />
          </div>
          <div style={{ marginTop: 10 }}>
            <Name text={l.team.name} width={600} max={sq ? 40 : 56} min={28} lines={2} align="left" color={GOLD} />
          </div>
          {o.subtitle && !sq && <div style={{ marginTop: 10, fontFamily: BODY, fontWeight: 600, fontSize: 26, color: soft }}>{o.subtitle}</div>}
        </div>
        <Crest team={l.team} crests={crests} size={sq ? 200 : story ? 310 : 274} />
      </div>
      <div style={{ position: "absolute", left: 60, width: 960, top: padY + head, height: room, display: "flex", flexWrap: "wrap", gap, alignContent: "center" }}>
        {cells.map((p, i) => card(p, lone && i === 0))}
      </div>
      {subs && (
        <div style={{ position: "absolute", left: 60, right: 60, bottom: padY + foot, height: 112 }}>
          <Subs l={l} width={960} height={104} />
        </div>
      )}
      <div style={{ position: "absolute", left: 60, right: 60, bottom: padY, height: foot - 26, paddingTop: 12, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: `3px solid ${GOLD}` }}>
        <Brand crests={crests} size={sq ? 0.85 : 1} />
        <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
          <Versus l={l} crests={crests} size={sq ? 26 : 32} width={340} align="right" />
          {o.showDate && <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 22, color: soft }}>{when(l)}</div>}
        </div>
      </div>
    </div>
  );
}

const DESIGNS: Record<LineupTemplateId, (p: Props) => ReactNode> = { formation: Formation, list: List, premium: Premium };
export function LineupGraphic(props: Props) {
  const Design = DESIGNS[props.options.template];
  return <Design {...props} />;
}
