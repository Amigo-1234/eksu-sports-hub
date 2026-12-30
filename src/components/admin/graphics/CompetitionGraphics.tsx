"use client";

import type { ReactNode } from "react";
import { GOLD, panelColour, SIZES, THEMES } from "@/lib/graphics/match-graphic";
import {
  completenessText, photoKey, rankText, signed, sliceScorers, type GraphicScorers, type GraphicTable, type ScorerRow, type ScorerTemplateId, type TableRow, type TableTemplateId,
} from "@/lib/graphics/records";
import { type Assets, BODY, Brand, caps, col, Crest, Name, Photo, Pitch } from "./parts";
import type { Base } from "./StudioShell";

const soft = "rgba(255,255,255,0.86)";
const INK = "#7a5a12";

/* ------------------------------- league table ------------------------------- */

export interface TableOptions extends Base {
  template: TableTemplateId;
  showSeason: boolean;
  showStage: boolean;
}
type TableProps = { table: GraphicTable; options: TableOptions; crests: Assets };

const where = (x: GraphicTable, o: TableOptions) => [o.showStage && !x.group ? x.stage : "", o.showSeason && !x.competition.includes(x.season) ? x.season : ""].filter(Boolean).join(" · ");
/** Row height that fits every team; no team is ever left out. */
export const tableRowHeight = (size: Base["size"], template: TableTemplateId, teams: number) => {
  const room = SIZES[size].height - (size === "square" ? 372 : size === "story" ? 820 : 470);
  return Math.min(template === "compact" ? 138 : 122, room / (teams + 0.7));
};

function Compact({ table: x, options: o, crests }: TableProps) {
  const t = THEMES[o.theme];
  const sq = o.size === "square";
  const story = o.size === "story";
  const row = tableRowHeight(o.size, "compact", x.rows.length);
  const started = x.state.phase !== "NOT_STARTED";
  const num = (v: string, w: number, strong = false) => <span style={{ ...caps, width: w, textAlign: "center", fontSize: row * (strong ? 0.6 : 0.46), color: strong ? GOLD : "#fff" }}>{v}</span>;
  const line = (r: TableRow) => (
    <div key={r.team.id} style={{ height: row, display: "flex", alignItems: "center", background: "rgba(255,255,255,0.055)", borderBottom: `4px solid ${t.base}`, boxSizing: "border-box" }}>
      <div style={{ ...caps, width: 92, alignSelf: "stretch", flex: "none", background: started && r.rank === 1 ? GOLD : t.lift, color: started && r.rank === 1 ? t.deep : "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: row * 0.5 }}>{started ? rankText(r.rank, x.rows) : "–"}</div>
      <div style={{ width: 98, display: "flex", justifyContent: "center", flex: "none" }}>
        <Crest team={r.team} crests={crests} size={Math.min(76, row * 0.8)} />
      </div>
      <Name text={r.team.name} width={430} max={row * 0.48} min={Math.min(24, row * 0.42)} lines={row > 74 ? 2 : 1} align="left" />
      <div style={{ marginLeft: "auto", display: "flex", alignItems: "center" }}>
        {num(String(r.played), 90)}
        {num(signed(r.goalDifference), 110)}
        {num(String(r.points), 120, true)}
      </div>
    </div>
  );
  return (
    <div style={{ position: "absolute", inset: 0, background: `linear-gradient(180deg, ${t.base}, ${t.deep})` }}>
      <Pitch w={SIZES[o.size].width} h={SIZES[o.size].height} color="#fff" opacity={0.05} />
      <div style={{ position: "absolute", inset: story ? "220px 60px 200px" : sq ? "38px 60px 34px" : "56px 60px 50px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div>
          <Name text={x.competition} width={960} max={sq ? 40 : 50} min={28} lines={2} align="left" color={GOLD} />
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 8 }}>
            <Name text={x.group ?? "League table"} width={620} max={sq ? 108 : 136} lines={1} align="left" />
            <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 25, color: soft, textAlign: "right", maxWidth: 330 }}>{where(x, o)}</div>
          </div>
          {o.subtitle && <div style={{ marginTop: 8, fontFamily: BODY, fontWeight: 600, fontSize: 27, color: soft }}>{o.subtitle}</div>}
        </div>
        <div>
          <div style={{ height: row * 0.7, display: "flex", alignItems: "center", justifyContent: "flex-end", fontFamily: BODY, fontWeight: 700, fontSize: 22, color: soft }}>
            <span style={{ width: 90, textAlign: "center" }}>Played</span>
            <span style={{ width: 110, textAlign: "center" }}>GD</span>
            <span style={{ width: 120, textAlign: "center", color: GOLD }}>Points</span>
          </div>
          {x.rows.map(line)}
        </div>
        <Foot crests={crests} left={x.state.label} right={`As of ${x.asOf}`} size={sq ? 0.8 : 0.95} />
      </div>
    </div>
  );
}

/** Brand on the left; status and reading time on the right. */
function Foot({ crests, left, right, size, color = "#fff", accent = GOLD }: { crests: Assets; left: string | null; right: string; size: number; color?: string; accent?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 30 }}>
      <Brand crests={crests} size={size} color={color} accent={accent} />
      <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 22, lineHeight: 1.4, color, textAlign: "right", maxWidth: 580 }}>
        {left && <div style={{ color: accent, fontWeight: 700 }}>{left}</div>}
        <div>{right}</div>
      </div>
    </div>
  );
}

function Full({ table: x, options: o, crests }: TableProps) {
  const t = THEMES[o.theme];
  const sq = o.size === "square";
  const story = o.size === "story";
  const row = tableRowHeight(o.size, "full", x.rows.length);
  const started = x.state.phase !== "NOT_STARTED";
  const W = [66, 58, 58, 58, 84, 92];
  const cell = (v: string, w: number, strong = false) => <span key={w + v} style={{ ...caps, width: w, textAlign: "center", fontSize: row * (strong ? 0.56 : 0.42), color: strong ? t.deep : t.base }}>{v}</span>;
  return (
    <div style={{ position: "absolute", inset: 0, background: "#f6f3ec" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: story ? 520 : sq ? 224 : 292, background: `linear-gradient(120deg, ${t.lift}, ${t.deep})`, borderBottom: `9px solid ${GOLD}` }} />
      <div style={{ position: "absolute", inset: story ? "220px 50px 200px" : sq ? "34px 50px 30px" : "46px 50px 44px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div style={{ height: story ? 290 : sq ? 170 : 226 }}>
          <Name text={x.group ?? "League table"} width={960} max={sq ? 86 : 116} lines={1} align="left" />
          <div style={{ marginTop: 10 }}>
            <Name text={x.competition} width={960} max={sq ? 38 : 46} min={26} lines={1} align="left" color={GOLD} />
          </div>
          <div style={{ marginTop: 8, fontFamily: BODY, fontWeight: 600, fontSize: 24, color: soft }}>{[where(x, o), o.subtitle].filter(Boolean).join(" · ")}</div>
        </div>
        <div>
          <div style={{ height: row * 0.7, display: "flex", alignItems: "center", fontFamily: BODY, fontWeight: 700, fontSize: 22, color: INK, borderBottom: `3px solid ${t.base}` }}>
            <span style={{ width: 70, textAlign: "center" }}>Pos</span>
            <span style={{ flex: 1, paddingLeft: 88 }}>Team</span>
            {["P", "W", "D", "L", "GD", "Pts"].map((h, i) => <span key={h} style={{ width: W[i], textAlign: "center" }}>{h}</span>)}
          </div>
          {x.rows.map((r, i) => (
            <div key={r.team.id} style={{ height: row, display: "flex", alignItems: "center", background: i % 2 ? "transparent" : `${t.base}12`, borderBottom: `1px solid ${t.base}26`, boxSizing: "border-box" }}>
              <span style={{ ...caps, width: 70, textAlign: "center", fontSize: row * 0.46, color: INK }}>{started ? rankText(r.rank, x.rows) : "–"}</span>
              <div style={{ width: 88, display: "flex", justifyContent: "center", flex: "none" }}>
                <Crest team={r.team} crests={crests} size={Math.min(64, row * 0.78)} />
              </div>
              <Name text={r.team.name} width={390} max={row * 0.44} min={Math.min(22, row * 0.4)} lines={row > 66 ? 2 : 1} align="left" color={t.base} />
              <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", alignSelf: "stretch" }}>
                {[r.played, r.won, r.drawn, r.lost].map((v, k) => <span key={k} style={{ display: "flex" }}>{cell(String(v), W[k])}</span>)}
                {cell(signed(r.goalDifference), W[4])}
                <span style={{ alignSelf: "stretch", display: "flex", alignItems: "center", background: started && r.rank === 1 ? GOLD : "transparent" }}>{cell(String(r.points), W[5], true)}</span>
              </div>
            </div>
          ))}
        </div>
        <Foot crests={crests} left={x.state.label} right={`As of ${x.asOf}`} size={sq ? 0.8 : 0.95} color={t.base} accent={INK} />
      </div>
    </div>
  );
}

export function TableGraphic(props: TableProps) {
  return props.options.template === "compact" ? <Compact {...props} /> : <Full {...props} />;
}

/* -------------------------------- top scorers -------------------------------- */

export interface ScorerOptions extends Base {
  template: ScorerTemplateId;
  count: number;
  showSeason: boolean;
  photos: Record<string, string>;
}
type ScorerProps = { scorers: GraphicScorers; options: ScorerOptions; crests: Assets };
const title = (x: GraphicScorers, o: ScorerOptions) => [x.competition, o.showSeason && !x.competition.includes(x.season) ? x.season : ""].filter(Boolean).join(" · ");
const notesOf = (x: GraphicScorers, more: string | null) => [more, completenessText(x.unnamed)].filter(Boolean) as string[];

function Rows({ rows, all, h, photos, crests, theme }: { rows: ScorerRow[]; all: ScorerRow[]; h: number; photos: ScorerOptions["photos"]; crests: Assets; theme: ScorerOptions["theme"] }) {
  const t = THEMES[theme];
  return rows.map((r, i) => {
    const src = photos[photoKey(r.team.id, r.name)];
    return (
      <div key={i} style={{ height: h, display: "flex", alignItems: "center", gap: 22, background: "rgba(255,255,255,0.06)", borderBottom: `5px solid ${t.base}`, boxSizing: "border-box" }}>
        <div style={{ ...caps, width: 100, alignSelf: "stretch", flex: "none", background: r.rank === 1 ? GOLD : t.lift, color: r.rank === 1 ? t.deep : "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: h * 0.44 }}>{rankText(r.rank, all)}</div>
        {src && <Photo src={src} size={h * 0.84} />}
        <Crest team={r.team} crests={crests} size={h * (src ? 0.56 : 0.72)} />
        <div style={{ flex: 1 }}>
          <Name text={r.name} width={src ? 420 : 520} max={h * 0.42} min={Math.min(26, h * 0.36)} lines={1} align="left" />
          <div style={{ marginTop: h * 0.05 }}>
            <Name text={r.team.name} width={src ? 420 : 520} max={h * 0.24} min={Math.min(18, h * 0.2)} lines={1} align="left" color={GOLD} />
          </div>
        </div>
        <span style={{ ...caps, width: 130, textAlign: "center", fontSize: h * 0.66, color: "#fff" }}>{r.goals}</span>
      </div>
    );
  });
}

function Board({ scorers: x, options: o, crests }: ScorerProps) {
  const t = THEMES[o.theme];
  const { width: W, height: H } = SIZES[o.size];
  const sq = o.size === "square";
  const story = o.size === "story";
  const { shown, more } = sliceScorers(x.rows, o.count);
  const notes = notesOf(x, more);
  const room = H - (sq ? 440 : story ? 900 : 540) - (o.subtitle ? 44 : 0);
  return (
    <div style={{ position: "absolute", inset: 0, background: `linear-gradient(180deg, ${t.base}, ${t.deep})` }}>
      <Pitch w={W} h={H} color="#fff" opacity={0.05} />
      <div style={{ position: "absolute", inset: story ? "220px 60px 200px" : sq ? "40px 60px 34px" : "60px 60px 50px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div>
          <Name text="Top scorers" width={960} max={sq ? 122 : 160} lines={1} align="left" />
          <div style={{ marginTop: 14 }}>
            <Name text={title(x, o)} width={960} max={sq ? 38 : 46} min={26} lines={2} align="left" color={GOLD} />
          </div>
          {o.subtitle && <div style={{ marginTop: 10, fontFamily: BODY, fontWeight: 600, fontSize: 27, color: soft }}>{o.subtitle}</div>}
        </div>
        <div>
          <div style={{ width: 130, marginLeft: "auto", textAlign: "center", fontFamily: BODY, fontWeight: 700, fontSize: 22, color: soft, paddingBottom: 10 }}>Goals</div>
          <Rows rows={shown} all={x.rows} h={Math.min(132, room / shown.length)} photos={o.photos} crests={crests} theme={o.theme} />
          {notes.length > 0 && <div style={{ marginTop: 14, fontFamily: BODY, fontWeight: 500, fontSize: 22, lineHeight: 1.4, color: soft }}>{notes.join(". ")}.</div>}
        </div>
        <Foot crests={crests} left={null} right={`As of ${x.asOf}`} size={sq ? 0.8 : 0.95} />
      </div>
    </div>
  );
}

function Spotlight({ scorers: x, options: o, crests }: ScorerProps) {
  const t = THEMES[o.theme];
  const { width: W, height: H } = SIZES[o.size];
  const sq = o.size === "square";
  const story = o.size === "story";
  const { shown, more } = sliceScorers(x.rows, Math.min(o.count, sq ? 5 : 8));
  const leaders = shown.filter((r) => r.rank === shown[0].rank);
  // One leader, or two level. With more, nobody is singled out.
  const heroes = leaders.length <= 2 ? leaders : [];
  const rest = shown.slice(heroes.length);
  const notes = notesOf(x, more);
  const pad = story ? 210 : sq ? 38 : 56;
  const heroH = heroes.length ? (sq ? 430 : story ? 720 : 560) : sq ? 150 : 240;
  const room = H - pad * 2 - heroH - (sq ? 156 : 160) - (notes.length ? 60 : 0);
  const face = sq ? 200 : 290;
  return (
    <div style={{ position: "absolute", inset: 0, background: t.deep, overflow: "hidden" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
        <path d={`M0 0H${W}V${pad + heroH * 0.92}L0 ${pad + heroH + 20}Z`} fill={heroes[0] ? panelColour(heroes[0].team.primary, t.deep) : t.lift} />
        <path d={`M0 ${pad + heroH + 20}L${W} ${pad + heroH * 0.92}`} stroke={GOLD} strokeWidth="7" />
      </svg>
      <div style={{ position: "absolute", left: 60, right: 60, top: pad, bottom: pad, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <Name text="Top scorers" width={420} max={sq ? 60 : 76} lines={1} align="left" />
            <Name text={title(x, o)} width={480} max={36} min={22} lines={2} align="right" />
          </div>
          {o.subtitle && <div style={{ marginTop: 8, fontFamily: BODY, fontWeight: 600, fontSize: 25, color: soft }}>{o.subtitle}</div>}
          {heroes.length === 1 && (
            <div style={{ height: heroH - (o.subtitle ? 156 : 110), display: "flex", alignItems: "center", gap: 40 }}>
              {o.photos[photoKey(heroes[0].team.id, heroes[0].name)] ? <Photo src={o.photos[photoKey(heroes[0].team.id, heroes[0].name)]} size={face} /> : <Crest team={heroes[0].team} crests={crests} size={face} />}
              <div style={{ flex: 1 }}>
                <Name text={heroes[0].name} width={400} max={sq ? 74 : 92} min={40} lines={3} align="left" />
                <div style={{ marginTop: 14 }}>
                  <Name text={heroes[0].team.name} width={400} max={36} min={24} lines={2} align="left" color={GOLD} />
                </div>
              </div>
              <div style={{ ...col, width: 220, flex: "none" }}>
                <span style={{ ...caps, fontSize: heroes[0].goals > 9 ? 210 : 290, lineHeight: 0.84, color: GOLD }}>{heroes[0].goals}</span>
                <span style={{ ...caps, fontSize: 42, marginTop: 12, color: "#fff" }}>{heroes[0].goals === 1 ? "Goal" : "Goals"}</span>
              </div>
            </div>
          )}
          {heroes.length === 2 && (
            <div style={{ height: heroH - (o.subtitle ? 156 : 110), display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              {heroes.map((r, i) => {
                const src = o.photos[photoKey(r.team.id, r.name)];
                return (
                  <div key={i} style={{ ...col, width: 460, gap: 14 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
                      {src ? <Photo src={src} size={face * 0.76} /> : <Crest team={r.team} crests={crests} size={face * 0.76} />}
                      <span style={{ ...caps, fontSize: sq ? 150 : 190, color: GOLD }}>{r.goals}</span>
                    </div>
                    <Name text={r.name} width={440} max={58} min={34} lines={2} />
                    <Name text={r.team.name} width={440} max={30} min={22} lines={1} color={GOLD} />
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div>
          {rest.length > 0 && <Rows rows={rest} all={x.rows} h={Math.min(116, room / rest.length)} photos={o.photos} crests={crests} theme={o.theme} />}
          {notes.length > 0 && <div style={{ marginTop: 12, fontFamily: BODY, fontWeight: 500, fontSize: 21, lineHeight: 1.4, color: soft }}>{notes.join(". ")}.</div>}
        </div>
        <Foot crests={crests} left={null} right={`As of ${x.asOf}`} size={sq ? 0.8 : 0.95} />
      </div>
    </div>
  );
}

export function ScorersGraphic(props: ScorerProps): ReactNode {
  return props.options.template === "board" ? <Board {...props} /> : <Spotlight {...props} />;
}
