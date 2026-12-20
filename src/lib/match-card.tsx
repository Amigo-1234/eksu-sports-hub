import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { crestOf } from "@/lib/crests";
import { scorersFor } from "@/lib/events";
import { formatTime } from "@/lib/format";
import { isFinished, isLive, showsScore, statusLongLabel } from "@/lib/status";
import type { MatchDetail, Team } from "@/lib/types";

/*
 * Shareable match card (Satori via next/og): a tall 1080×1920 image for
 * WhatsApp Status and a 1200×630 one for link previews. Only flexbox and
 * inline styles; crests and fonts are read from disk and inlined.
 */

/** Bump when the card design changes, so cached cards are redrawn. */
export const CARD_DESIGN_VERSION = 2;

export type CardFormat = "status" | "wide";
export const CARD_SIZE: Record<CardFormat, { width: number; height: number }> = {
  status: { width: 1080, height: 1920 },
  wide: { width: 1200, height: 630 },
};

const ROOT = process.cwd();
const fontCache: { barlow?: Buffer; inter?: Buffer } = {};
export async function cardFonts() {
  fontCache.barlow ??= await readFile(join(ROOT, "src/assets/fonts/barlow-condensed-800.ttf"));
  fontCache.inter ??= await readFile(join(ROOT, "src/assets/fonts/inter-600.ttf"));
  return [
    { name: "Barlow", data: fontCache.barlow, weight: 800 as const, style: "normal" as const },
    { name: "Inter", data: fontCache.inter, weight: 600 as const, style: "normal" as const },
  ];
}

export async function fileDataUri(publicPath: string, type: string) {
  try {
    const buf = await readFile(join(ROOT, "public", publicPath));
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

/** An uploaded crest (Supabase Storage), inlined for Satori. */
async function remoteDataUri(url: string) {
  try {
    const res = await fetch(url, { next: { revalidate: 86400 } });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "image/png";
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The team's official crest, or the site's shield in its colours. The shield
 * carries no text: the server has no system fonts, so the team code is drawn
 * on top by Satori with the card's own font (see teamBlock).
 */
async function crestUri(team: Team): Promise<{ uri: string; official: boolean }> {
  const file = crestOf(team);
  if (file) {
    const uri = /^https:/.test(file) ? await remoteDataUri(file) : await fileDataUri(file, "image/png");
    if (uri) return { uri, official: true };
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 112"><path d="M50 3 92 16v38c0 28-19 46-42 55C27 100 8 82 8 54V16Z" fill="${esc(team.colors.primary)}" stroke="${esc(team.colors.secondary)}" stroke-width="5"/></svg>`;
  return { uri: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, official: false };
}

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Lagos" });

function chip(m: MatchDetail): { label: string; bg: string; fg: string } {
  if (isLive(m.status)) return { label: m.status === "HALF_TIME" ? "HALF-TIME" : "LIVE", bg: BRAND.live, fg: "#fff" };
  if (m.status === "FULL_TIME") return { label: "FULL-TIME", bg: "#ffffff", fg: INK };
  if (m.status === "SCHEDULED") return { label: "MATCHDAY", bg: GOLD, fg: INK };
  return { label: statusLongLabel(m.status).toUpperCase(), bg: "rgba(255,255,255,0.14)", fg: "#fff" };
}

export const BRAND = { deep: "#3d0d1e", mid: "#6b1530", gold: "#f2b631", live: "#e5383b" };
const INK = "#0b1220";
const GOLD = "#e8b84a";

/** "Na Royal FC Player 7" placeholders carry no real name: show the minute only. */
const scorerName = (label: string) => (/\bPlayer(\s+\d+)?$/i.test(label) ? "" : label);

/** Strip the internal "(EKSU Galacticos FA)" suffix some competitions carry. */
const compName = (n: string) => n.replace(/\s*\(.*\)\s*$/, "");

/**
 * Matchday-ticket share card, the same look as the homepage banner: both clubs'
 * colours face to face, crest on a white disc, the score (or VS) between them,
 * scorers under each side, then date · kick-off · venue.
 */
export async function MatchCard({ match: m, format }: { match: MatchDetail; format: CardFormat }) {
  const tall = format === "status";
  const [home, away, logo] = await Promise.all([crestUri(m.homeTeam), crestUri(m.awayTeam), fileDataUri("brand/eksu-crest-192.png", "image/png")]);
  const scored = showsScore(m.status) && m.score;
  const c = chip(m);
  const venue = m.venue && m.venue.id !== "tbc" ? m.venue.name : "TBC";
  const u = tall ? 1 : 0.56; // scale unit for the wide card
  const px = (n: number) => Math.round(n * u);
  const sc = (side: "home" | "away") => scorersFor(m, side).slice(0, tall ? 5 : 3);
  const crest = tall ? 300 : 96;

  const panel = (t: Team, cr: { uri: string; official: boolean }, side: "home" | "away") => (
    <div style={{ display: "flex", flex: 1, position: "relative", flexDirection: "column", alignItems: "center", justifyContent: "center", backgroundColor: t.colors.primary, padding: tall ? "50px 24px 130px" : "14px 16px 14px" }}>
      <div style={{ display: "flex", position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundImage: `linear-gradient(180deg, rgba(8,12,22,0.42) 0%, rgba(8,12,22,0.72) 60%, ${INK} 100%)` }} />
      <div style={{ display: "flex", position: "relative", width: crest + px(44), height: crest + px(44), borderRadius: 9999, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", position: "relative", width: crest, height: crest, alignItems: "center", justifyContent: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori renders plain img */}
          <img src={cr.uri} width={crest} height={crest} style={{ position: "absolute", top: 0, left: 0, objectFit: "contain" }} alt="" />
          {!cr.official && (
            <div style={{ display: "flex", marginTop: -crest * 0.08, fontFamily: "Barlow", fontSize: crest * (t.code.length > 3 ? 0.22 : 0.3), color: "#fff", letterSpacing: 1 }}>{t.code}</div>
          )}
        </div>
      </div>
      <div style={{ display: "flex", position: "relative", marginTop: px(34), fontFamily: "Barlow", fontSize: tall ? 64 : 34, lineHeight: 1.02, color: "#fff", textAlign: "center", textTransform: "uppercase", maxWidth: tall ? 460 : 300, justifyContent: "center" }}>
        {t.name}
      </div>
      {tall && <div style={{ display: "flex", position: "relative", marginTop: 14, fontFamily: "Inter", fontSize: 24, letterSpacing: 5, color: "rgba(255,255,255,0.6)" }}>{side === "home" ? "HOME" : "AWAY"}</div>}
    </div>
  );

  const scorers = (side: "home" | "away") => (
    <div style={{ display: "flex", flex: 1, flexDirection: "column", alignItems: side === "home" ? "flex-end" : "flex-start", padding: tall ? "0 40px" : "0 20px" }}>
      {sc(side).map((l) => {
        const name = scorerName(l.label);
        return (
          <div key={l.label + l.minutes.join()} style={{ display: "flex", alignItems: "center", marginTop: px(12), fontFamily: "Inter", fontSize: tall ? 34 : 18, color: "rgba(255,255,255,0.92)" }}>
            <div style={{ display: "flex", width: px(16), height: px(16), borderRadius: 9999, backgroundColor: GOLD, marginRight: px(12) }} />
            {name ? `${name}  ${l.minutes.join(", ")}` : `Goal  ${l.minutes.join(", ")}`}
          </div>
        );
      })}
    </div>
  );

  const facts: [string, string][] = [
    ["DATE", DAY.format(new Date(m.kickoffAt)).toUpperCase()],
    ["KICK-OFF", `${formatTime(m.kickoffAt)} WAT`],
    ["VENUE", venue.toUpperCase()],
  ];
  const hasScorers = scored && (sc("home").length > 0 || sc("away").length > 0);

  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", backgroundColor: INK, color: "#fff" }}>
      {/* brand + state */}
      <div style={{ display: "flex", flexShrink: 0, alignItems: "center", justifyContent: "space-between", padding: tall ? "64px 60px 40px" : "18px 34px 10px" }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          {logo && (
            // eslint-disable-next-line @next/next/no-img-element -- Satori renders plain img
            <img src={logo} width={tall ? 84 : 44} height={tall ? 84 : 44} style={{ borderRadius: 12, backgroundColor: "#fff" }} alt="" />
          )}
          <div style={{ display: "flex", marginLeft: px(22), fontFamily: "Barlow", fontSize: tall ? 54 : 30, letterSpacing: 2 }}>
            EKSU <span style={{ color: GOLD, marginLeft: px(12) }}>SPORTS HUB</span>
          </div>
        </div>
        <div style={{ display: "flex", padding: tall ? "14px 30px" : "7px 18px", borderRadius: 9999, backgroundColor: c.bg, color: c.fg, fontFamily: "Barlow", fontSize: tall ? 36 : 22, letterSpacing: 3 }}>{c.label}</div>
      </div>
      <div style={{ display: "flex", flexShrink: 0, alignItems: "center", justifyContent: "space-between", padding: tall ? "0 60px 36px" : "0 34px 12px" }}>
        <div style={{ display: "flex", fontFamily: "Barlow", fontSize: tall ? 38 : 20, letterSpacing: tall ? 4 : 3, color: GOLD, textTransform: "uppercase", maxWidth: tall ? 960 : 760 }}>
          {`${compName(m.competition.name)}${m.round && !compName(m.competition.name).toLowerCase().includes(m.round.toLowerCase()) ? ` · ${m.round}` : ""}`}
        </div>
        {!tall && <div style={{ display: "flex", fontFamily: "Barlow", fontSize: 20, letterSpacing: 2, color: "rgba(255,255,255,0.7)" }}>eksusportshub.com.ng</div>}
      </div>

      {/* the two clubs */}
      <div style={{ display: "flex", position: "relative", ...(tall ? { height: 860, flexShrink: 0 } : { flex: 1 }) }}>
        {panel(m.homeTeam, home, "home")}
        {panel(m.awayTeam, away, "away")}
        {!tall && (
          <div style={{ display: "flex", position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems: "center", justifyContent: "center" }}>
          {scored ? (
            <div style={{ display: "flex", alignItems: "center", padding: tall ? "18px 40px" : "8px 22px", borderRadius: px(28), backgroundColor: INK, border: "2px solid rgba(255,255,255,0.16)", fontFamily: "Barlow", fontSize: tall ? 170 : 92, lineHeight: 1 }}>
              {m.score!.home}
              <span style={{ color: "rgba(255,255,255,0.35)", margin: tall ? "0 22px" : "0 12px" }}>–</span>
              {m.score!.away}
            </div>
          ) : (
            <div style={{ display: "flex", width: tall ? 150 : 84, height: tall ? 150 : 84, borderRadius: 9999, alignItems: "center", justifyContent: "center", backgroundColor: INK, border: "2px solid rgba(255,255,255,0.16)", fontFamily: "Barlow", fontSize: tall ? 64 : 36, color: GOLD, letterSpacing: 2 }}>VS</div>
          )}
          </div>
        )}
      </div>

      {tall && (
        <div style={{ display: "flex", flexShrink: 0, justifyContent: "center", marginTop: -110 }}>
          {scored ? (
            <div style={{ display: "flex", alignItems: "center", padding: tall ? "18px 40px" : "8px 22px", borderRadius: px(28), backgroundColor: INK, border: "2px solid rgba(255,255,255,0.16)", fontFamily: "Barlow", fontSize: 230, lineHeight: 1 }}>
              {m.score!.home}
              <span style={{ color: "rgba(255,255,255,0.35)", margin: tall ? "0 22px" : "0 12px" }}>–</span>
              {m.score!.away}
            </div>
          ) : (
            <div style={{ display: "flex", width: 180, height: 180, borderRadius: 9999, alignItems: "center", justifyContent: "center", backgroundColor: INK, border: "2px solid rgba(255,255,255,0.16)", fontFamily: "Barlow", fontSize: 72, color: GOLD, letterSpacing: 2 }}>VS</div>
          )}
        </div>
      )}

      {hasScorers && (
        <div style={{ display: "flex", flexShrink: 0, padding: tall ? "26px 0 10px" : "4px 0 2px" }}>
          {scorers("home")}
          {scorers("away")}
        </div>
      )}

      {/* ticket strip */}
      <div style={{ display: "flex", flexShrink: 0, margin: tall ? "40px 60px 0" : "10px 34px 18px", borderTop: "2px solid rgba(255,255,255,0.12)", borderBottom: "2px solid rgba(255,255,255,0.12)" }}>
        {facts.map(([k, v], i) => (
          <div key={k} style={{ display: "flex", flex: 1, flexDirection: "column", alignItems: "center", padding: tall ? "26px 10px" : "10px 6px", borderLeft: i ? "2px solid rgba(255,255,255,0.12)" : "none" }}>
            <div style={{ display: "flex", fontFamily: "Inter", fontSize: tall ? 22 : 13, letterSpacing: 4, color: "rgba(255,255,255,0.5)" }}>{k}</div>
            <div style={{ display: "flex", marginTop: px(8), fontFamily: "Barlow", fontSize: tall ? 40 : 24, letterSpacing: 1, textAlign: "center" }}>{v}</div>
          </div>
        ))}
      </div>

      {/* call to action (tall card only; the wide card carries the address in its header) */}
      {tall && (
      <div style={{ display: "flex", flex: 1, flexDirection: "column", alignItems: "center", justifyContent: "flex-end", padding: tall ? "0 60px 80px" : "12px 34px 18px" }}>
        {tall && (
          <div style={{ display: "flex", fontFamily: "Inter", fontSize: 30, color: "rgba(255,255,255,0.78)", marginBottom: 18 }}>
            {m.status === "SCHEDULED" ? "Predict the score and follow it live" : isFinished(m.status) ? "Full report, line-ups and stats" : "Follow every minute live"}
          </div>
        )}
        <div style={{ display: "flex", fontFamily: "Barlow", fontSize: 48, color: GOLD, letterSpacing: 2 }}>eksusportshub.com.ng</div>
      </div>
      )}
    </div>
  );
}
