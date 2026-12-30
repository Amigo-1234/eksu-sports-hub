"use client";

import { useState } from "react";
import { pngName } from "@/lib/graphics/match-graphic";
import {
  arrangementsFor, contentKey, hasPositions, LINEUP_TEMPLATES, lineupBlock, lineupNotes, playerText, startingTitle, type Arrangement, type GraphicLineup, type LineupTemplateId,
} from "@/lib/graphics/records";
import { LineupGraphic, type LineupOptions } from "./LineupGraphic";
import { PhotoPicker } from "./PhotoPicker";
import { Blocked, Choices, StudioShell, type Refresh } from "./StudioShell";

/** A confirmed starting line-up as a picture. Players, numbers and formation cannot be typed. */
export function LineupEditor({ lineup, arrangements, refresh, onRecord }: { lineup: GraphicLineup; arrangements: Arrangement[]; refresh: Refresh<GraphicLineup>; onRecord: (l: GraphicLineup) => void }) {
  const placed = hasPositions(lineup);
  const shapes = arrangementsFor(lineup, arrangements);
  const [template, setTemplate] = useState<LineupTemplateId>(placed ? "formation" : "list");
  const [shape, setShape] = useState("");
  const [show, setShow] = useState({ showCompetition: true, showDate: true, showSubs: true });
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const block = lineupBlock(lineup);
  if (block) return <Blocked title="This line-up cannot be shared yet." {...block} />;

  const arrangement = placed ? null : (shapes.find((a) => a.code === shape) ?? shapes[0] ?? null);
  const usable = placed || arrangement ? template : template === "formation" ? "list" : template;
  const sheet = `/admin/matches/${lineup.matchId}/lineup/${lineup.side}`;
  const keyOf = (i: number) => `${i}|${lineup.starters[i].name ?? ""}`;
  const options = { ...show, template: usable, arrangement, photos: Object.fromEntries(lineup.starters.flatMap((_, i) => (photos[keyOf(i)] ? [[i, photos[keyOf(i)]]] : []))) };
  const title = startingTitle(lineup.starters.length);
  const toggle = (key: keyof typeof show, label: string, has = true) => ({ label, has, on: show[key], set: (on: boolean) => setShow((s) => ({ ...s, [key]: on })) });

  return (
    <StudioShell<GraphicLineup>
      label={`${title} graphic: ${lineup.team.name}`}
      assets={[lineup.team, lineup.opponent].flatMap((t) => (t.crest ? [{ src: t.crest, owner: t.name }] : []))}
      controls={
        <>
          <Choices<LineupTemplateId>
            legend="Design"
            value={usable}
            options={(Object.keys(LINEUP_TEMPLATES) as LineupTemplateId[]).filter((id) => id !== "formation" || placed || arrangement).map((id) => ({ id, label: LINEUP_TEMPLATES[id].label }))}
            onChange={setTemplate}
            hint={LINEUP_TEMPLATES[usable].hint}
          />
          {!placed && usable === "formation" && arrangement && (
            <Choices legend="Arrangement, for this picture only" value={arrangement.code} options={shapes.map((a) => ({ id: a.code, label: a.code }))} onChange={setShape} hint="The team sheet has no positions. Check that every player stands in the right place. The official line-up is not changed." />
          )}
          {usable !== "formation" && <PhotoPicker players={lineup.starters.map((p, i) => ({ key: keyOf(i), saved: p.photo, label: `${p.number ?? "–"} ${playerText(p)}` }))} photos={photos} onChange={setPhotos} />}
        </>
      }
      toggles={[toggle("showCompetition", "Competition"), toggle("showDate", "Date and kick-off"), ...(usable === "formation" ? [] : [toggle("showSubs", lineup.subs.length ? "Substitutes (not on Square)" : "Substitutes", lineup.subs.length > 0)])]}
      notes={lineupNotes(lineup)}
      official={{ text: "Players, numbers and formation come from the confirmed line-up and cannot be changed here.", href: sheet, action: "Something wrong? Correct the line-up" }}
      render={(base, assets) => <LineupGraphic lineup={lineup} options={{ ...options, ...base } as LineupOptions} crests={assets} />}
      refresh={refresh}
      changed={(fresh) => contentKey(fresh) !== contentKey(lineup)}
      onRecord={onRecord}
      fileName={(size, scale) => pngName([lineup.team.name, title, usable], size, scale)}
      subtitleHint="e.g. Presented by the media team"
    />
  );
}
