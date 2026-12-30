"use client";

import { competitionLine, dateParts, GOLD, panelColour, SIZES, THEMES } from "@/lib/graphics/match-graphic";
import { potmGoals, share, votesText, type GraphicPotm } from "@/lib/graphics/records";
import { type Assets, BODY, Brand, caps, Crest, Name, Photo } from "./parts";
import type { Base } from "./StudioShell";

export interface PotmOptions extends Base {
  showVotes: boolean;
  showGoals: boolean;
  showCompetition: boolean;
  photo: string | null;
}
const soft = "rgba(255,255,255,0.86)";

/** The fans' player of the match: name, team, the score and the vote. */
export function PotmGraphic({ record: p, options: o, crests }: { record: GraphicPotm; options: PotmOptions; crests: Assets }) {
  const { width: W, height: H } = SIZES[o.size];
  const t = THEMES[o.theme];
  const sq = o.size === "square";
  const story = o.size === "story";
  const win = p.vote!.leaders[0];
  const team = p[win.side];
  const c = competitionLine(p.facts);
  const d = dateParts(p.facts);
  const goals = potmGoals(p);
  const pad = story ? 210 : sq ? 44 : 64;
  const face = sq ? 330 : story ? 560 : 440;
  const colour = panelColour(team.primary, t.deep);
  const facts = [win.shirt ? `No. ${win.shirt}` : "", o.showGoals && goals ? `${goals} goal${goals === 1 ? "" : "s"}` : "", o.showVotes ? `${share(win.votes, p.vote!.total)}% of ${votesText(p.vote!.total)}` : ""].filter(Boolean);
  const cut = pad + (sq ? 150 : 210) + face * 0.62;
  return (
    <div style={{ position: "absolute", inset: 0, background: t.deep, overflow: "hidden" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
        <path d={`M0 0H${W}V${cut - 60}L0 ${cut + 70}Z`} fill={colour} />
        {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${i * 150 - 120} ${cut + 90}L${i * 150 + 260} -20`} stroke="#fff" strokeOpacity="0.045" strokeWidth="34" />)}
        <path d={`M0 ${cut + 70}L${W} ${cut - 60}`} stroke={GOLD} strokeWidth="7" />
      </svg>
      <div style={{ position: "absolute", left: 60, right: 60, top: pad, bottom: pad, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: sq ? 28 : 34, color: GOLD, marginBottom: 10 }}>Voted by fans</div>
          <Name text="Player of the match" width={960} max={sq ? 86 : 112} lines={1} />
        </div>
        {o.photo ? <Photo src={o.photo} size={face} /> : <Crest team={team} crests={crests} size={face * 0.9} />}
        <div style={{ textAlign: "center" }}>
          <Name text={win.name} width={960} max={sq ? 100 : 136} min={48} lines={2} />
          <div style={{ marginTop: 14, display: "flex", alignItems: "center", justifyContent: "center", gap: 18 }}>
            {o.photo && <Crest team={team} crests={crests} size={sq ? 58 : 76} />}
            <span style={{ ...caps, fontSize: team.name.length > 30 ? 34 : sq ? 42 : 52, color: GOLD }}>{team.name}</span>
          </div>
          {facts.length > 0 && <div style={{ marginTop: 16, fontFamily: BODY, fontWeight: 600, fontSize: sq ? 27 : 32, color: "#fff" }}>{facts.join(" · ")}</div>}
          {o.subtitle && <div style={{ marginTop: 10, fontFamily: BODY, fontWeight: 600, fontSize: 26, color: soft }}>{o.subtitle}</div>}
        </div>
        <div style={{ width: 960, borderTop: `3px solid ${GOLD}`, paddingTop: sq ? 16 : 24, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24 }}>
          <Brand crests={crests} size={sq ? 0.8 : 0.95} />
          <div style={{ textAlign: "right" }}>
            <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 14 }}>
              <Crest team={p.home} crests={crests} size={sq ? 44 : 54} />
              <span style={{ ...caps, fontSize: sq ? 40 : 50, color: "#fff" }}>
                {p.facts.score?.home}–{p.facts.score?.away}
              </span>
              <Crest team={p.away} crests={crests} size={sq ? 44 : 54} />
            </div>
            <div style={{ marginTop: 8, fontFamily: BODY, fontWeight: 600, fontSize: 21, lineHeight: 1.35, color: soft }}>{[o.showCompetition ? c.name : "", `${d.day} ${d.month} ${d.year}`].filter(Boolean).join(" · ")}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
