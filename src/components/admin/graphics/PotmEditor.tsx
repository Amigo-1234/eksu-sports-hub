"use client";

import { useState } from "react";
import { pngName } from "@/lib/graphics/match-graphic";
import { contentKey, FEW_VOTES, POTM_TITLE, potmBlock, potmGoals, votesText, type GraphicPotm } from "@/lib/graphics/records";
import { PhotoPicker } from "./PhotoPicker";
import { PotmGraphic } from "./PotmGraphic";
import { Blocked, StudioShell, type Refresh } from "./StudioShell";

/** The winner of the fans' vote on the site. The winner cannot be chosen here. */
export function PotmEditor({ record, refresh, onRecord }: { record: GraphicPotm; refresh: Refresh<GraphicPotm>; onRecord: (r: GraphicPotm) => void }) {
  const [show, setShow] = useState({ showVotes: true, showGoals: true, showCompetition: true });
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const block = potmBlock(record);
  if (block) return <Blocked title="There is no player of the match to share." {...block} />;
  const win = record.vote!.leaders[0];
  const key = `${win.side}|${win.name}`;
  const toggle = (k: keyof typeof show, label: string, has = true) => ({ label, has, on: show[k], set: (on: boolean) => setShow((s) => ({ ...s, [k]: on })) });
  return (
    <StudioShell<GraphicPotm>
      label={`${POTM_TITLE}: ${win.name}`}
      assets={[record.home, record.away].flatMap((t) => (t.crest ? [{ src: t.crest, owner: t.name }] : []))}
      controls={<PhotoPicker players={[{ key, label: win.name, saved: win.photo }]} photos={photos} onChange={setPhotos} />}
      toggles={[toggle("showVotes", "Votes"), toggle("showGoals", "Goals", potmGoals(record) > 0), toggle("showCompetition", "Competition")]}
      notes={record.vote!.total < FEW_VOTES ? [{ text: `Only ${votesText(record.vote!.total)}. Think about whether this is enough to share.`, fix: null }] : []}
      official={{ text: "The winner comes from the fans' vote on the match page and cannot be changed here.", href: `/matches/${record.matchId}`, action: "See the vote" }}
      render={(base, assets) => <PotmGraphic record={record} options={{ ...show, photo: photos[key] ?? null, ...base }} crests={assets} />}
      refresh={refresh}
      changed={(fresh) => contentKey(fresh) !== contentKey(record)}
      onRecord={onRecord}
      fileName={(size, scale) => pngName([win.name, "player of the match"], size, scale)}
      subtitleHint="e.g. Thank you for voting"
    />
  );
}
