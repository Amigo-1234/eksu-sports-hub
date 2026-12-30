"use client";

import { GOLD, SIZES, THEMES } from "@/lib/graphics/match-graphic";
import type { RoundUpMatch } from "@/lib/graphics/round-up";
import { type Assets, BODY, Brand, caps, Crest, Name, Pitch } from "./parts";
import type { Base } from "./StudioShell";

export interface RoundUpOptions extends Base {
  title: string;
  range: string;
  asOf: string;
  /** "1 of 2", or empty for a single picture. */
  page: string;
}
const soft = "rgba(255,255,255,0.86)";

/** Several results or fixtures, one row each. */
export function RoundUpGraphic({ matches, options: o, crests }: { matches: RoundUpMatch[]; options: RoundUpOptions; crests: Assets }) {
  const { width: W, height: H } = SIZES[o.size];
  const t = THEMES[o.theme];
  const sq = o.size === "square";
  const story = o.size === "story";
  const one = new Set(matches.map((m) => m.competitionId)).size === 1 ? matches[0].competition : null;
  const room = H - (sq ? 372 : story ? 860 : 470) - (o.subtitle ? 40 : 0) - (one ? 36 : 0);
  const h = Math.min(sq ? 150 : 170, room / matches.length);
  const side = (m: RoundUpMatch, which: "home" | "away") => {
    const lost = m.score && (which === "home" ? m.score.home < m.score.away : m.score.away < m.score.home);
    const crest = <Crest team={m[which]} crests={crests} size={Math.min(84, h * 0.56)} />;
    return (
      <div style={{ width: 385, display: "flex", alignItems: "center", gap: 16, justifyContent: which === "home" ? "flex-end" : "flex-start", opacity: lost ? 0.8 : 1 }}>
        {which === "away" && crest}
        <Name text={m[which].name} width={280} max={Math.min(42, h * 0.3)} min={20} lines={2} align={which === "home" ? "right" : "left"} />
        {which === "home" && crest}
      </div>
    );
  };
  return (
    <div style={{ position: "absolute", inset: 0, background: `linear-gradient(180deg, ${t.base}, ${t.deep})` }}>
      <Pitch w={W} h={H} color="#fff" opacity={0.05} />
      <div style={{ position: "absolute", inset: story ? "220px 50px 200px" : sq ? "38px 50px 32px" : "56px 50px 48px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div>
          <Name text={o.title} width={980} max={sq ? 104 : 140} lines={1} align="left" />
          <div style={{ marginTop: 12 }}>
            <Name text={one ?? o.range} width={980} max={sq ? 36 : 44} min={26} lines={1} align="left" color={GOLD} />
          </div>
          {one && <div style={{ marginTop: 8, fontFamily: BODY, fontWeight: 600, fontSize: 26, color: "#fff" }}>{o.range}</div>}
          {o.subtitle && <div style={{ marginTop: 8, fontFamily: BODY, fontWeight: 600, fontSize: 26, color: soft }}>{o.subtitle}</div>}
        </div>
        <div>
          {matches.map((m) => (
            <div key={m.id} style={{ height: h, boxSizing: "border-box", padding: "4px 0" }}>
              <div style={{ height: "100%", background: "rgba(255,255,255,0.06)", display: "flex", flexDirection: "column", justifyContent: "center" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14 }}>
                  {side(m, "home")}
                  <div style={{ ...caps, width: 170, height: h * 0.5, flex: "none", background: m.score ? GOLD : t.lift, color: m.score ? t.deep : "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: m.score ? h * 0.42 : Math.min(38, h * 0.28) }}>{m.score ? `${m.score.home}–${m.score.away}` : m.time}</div>
                  {side(m, "away")}
                </div>
                <div style={{ marginTop: h * 0.04, textAlign: "center", fontFamily: BODY, fontWeight: 600, fontSize: Math.min(21, h * 0.17), color: soft }}>{[m.day, one ? "" : m.competition, m.round, m.walkover ? "Walkover" : ""].filter(Boolean).join(" · ")}</div>
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Brand crests={crests} size={sq ? 0.8 : 0.95} />
          <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 22, lineHeight: 1.4, color: soft, textAlign: "right" }}>
            {o.page && <div style={{ color: GOLD, fontWeight: 700 }}>{o.page}</div>}
            <div>As of {o.asOf}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
