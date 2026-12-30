"use client";

import { useState } from "react";
import { freshCompetitionRecord } from "@/lib/admin/actions/graphics";
import { pngName } from "@/lib/graphics/match-graphic";
import {
  completenessText, contentKey, photoKey, SCORER_COUNTS, SCORER_TEMPLATES, sliceScorers, TABLE_TEMPLATES, type GraphicScorers, type GraphicTable, type ScorerTemplateId, type TableTemplateId,
} from "@/lib/graphics/records";
import type { CompetitionRecord } from "@/lib/graphics/server";
import { ScorersGraphic, TableGraphic } from "./CompetitionGraphics";
import { PhotoPicker } from "./PhotoPicker";
import { Blocked, Choices, StudioShell, type Refresh } from "./StudioShell";

const crestsOf = (teams: { name: string; crest: string | null }[]) => teams.flatMap((t) => (t.crest ? [{ src: t.crest, owner: t.name }] : []));
const tableId = (t: GraphicTable) => `${t.stage}|${t.group ?? ""}`;

/** League table and top-scorer graphics for one competition. */
export function CompetitionStudio({ initial, start, refresh = freshCompetitionRecord }: { initial: CompetitionRecord; start: "table" | "scorers"; refresh?: typeof freshCompetitionRecord }) {
  const [record, setRecord] = useState(initial);
  const [kind, setKind] = useState(start);
  if (record.draft) return <Blocked why="This competition is still a draft, so fans cannot see it. Activate it first." href={`/admin/competitions/${record.id}`} action="Open the competition" />;
  const tabs = <Choices legend="What do you want to make?" value={kind} options={[{ id: "table", label: "League table" }, { id: "scorers", label: "Top scorers" }]} onChange={setKind} />;
  return (
    <div className="space-y-6">
      {tabs}
      {kind === "table" ? <TableEditor record={record} refresh={refresh} onRecord={setRecord} /> : <ScorersEditor record={record} refresh={refresh} onRecord={setRecord} />}
    </div>
  );
}

type Props = { record: CompetitionRecord; refresh: typeof freshCompetitionRecord; onRecord: (r: CompetitionRecord) => void };

function TableEditor({ record, refresh, onRecord }: Props) {
  const [picked, setPicked] = useState(record.tables[0] ? tableId(record.tables[0]) : "");
  const [template, setTemplate] = useState<TableTemplateId>("compact");
  const [show, setShow] = useState({ showSeason: true, showStage: true });
  const table = record.tables.find((t) => tableId(t) === picked) ?? record.tables[0];
  if (!table) return <Blocked why="This competition has no league table: it is a knockout or a set of friendlies, or no teams are entered." href={`/admin/standings?competition=${record.id}`} action="Open standings" />;

  const stages = [...new Set(record.tables.map((t) => t.stage))];
  const inStage = record.tables.filter((t) => t.stage === table.stage);
  const again: Refresh<CompetitionRecord> = () => refresh(record.id);
  return (
    <StudioShell<CompetitionRecord>
      label={`${table.group ?? "League"} table: ${table.competition}`}
      assets={crestsOf(table.rows.map((r) => r.team))}
      controls={
        <>
          {stages.length > 1 && <Choices legend="Stage" value={table.stage} options={stages.map((s) => ({ id: s, label: s }))} onChange={(s) => setPicked(tableId(record.tables.find((t) => t.stage === s)!))} />}
          {inStage.length > 1 && <Choices legend="Group" value={tableId(table)} options={inStage.map((t) => ({ id: tableId(t), label: t.group ?? t.stage }))} onChange={setPicked} />}
          <Choices<TableTemplateId> legend="Design" value={template} options={(Object.keys(TABLE_TEMPLATES) as TableTemplateId[]).map((id) => ({ id, label: TABLE_TEMPLATES[id].label }))} onChange={setTemplate} hint={TABLE_TEMPLATES[template].hint} />
        </>
      }
      toggles={[
        { label: "Season", has: Boolean(table.season), on: show.showSeason, set: (on) => setShow((s) => ({ ...s, showSeason: on })) },
        ...(table.group ? [] : [{ label: "Stage name", has: true, on: show.showStage, set: (on: boolean) => setShow((s) => ({ ...s, showStage: on })) }]),
      ]}
      notes={[
        ...table.state.notes.map((text) => ({ text, fix: /result|finished/.test(text) ? `/admin/matches/attention?period=365&competition=${record.id}` : null })),
        ...(table.rows.length > 14 ? [{ text: `${table.rows.length} teams: use Portrait or Story so the names stay easy to read.`, fix: null }] : []),
      ]}
      official={{ text: "Positions and points come from the official standings and cannot be changed here.", href: `/admin/standings?competition=${record.id}`, action: "Open standings" }}
      render={(base, assets) => <TableGraphic table={table} options={{ template, ...show, ...base }} crests={assets} />}
      refresh={again}
      changed={(fresh) => {
        const now = fresh.tables.find((t) => tableId(t) === tableId(table));
        return fresh.draft || !now || contentKey(now) !== contentKey(table);
      }}
      onRecord={onRecord}
      fileName={(size, scale) => pngName([table.competition, table.group ?? "table", template], size, scale)}
      subtitleHint="e.g. Follow every match with us"
    />
  );
}

function ScorersEditor({ record, refresh, onRecord }: Props) {
  const [template, setTemplate] = useState<ScorerTemplateId>("board");
  const [count, setCount] = useState("5");
  const [season, setSeason] = useState(true);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const s: GraphicScorers = record.scorers;
  if (!s.rows.length) return <Blocked why={s.unnamed ? `Goals were scored, but no scorer is named yet (${completenessText(s.unnamed)}).` : "No goal is recorded in this competition yet."} href={`/admin/matches/attention?period=365&competition=${record.id}`} action="Open match records" />;
  const { shown } = sliceScorers(s.rows, Number(count));
  const again: Refresh<CompetitionRecord> = () => refresh(record.id);
  return (
    <StudioShell<CompetitionRecord>
      label={`Top scorers: ${s.competition}`}
      assets={crestsOf(shown.map((r) => r.team))}
      controls={
        <>
          <Choices<ScorerTemplateId> legend="Design" value={template} options={(Object.keys(SCORER_TEMPLATES) as ScorerTemplateId[]).map((id) => ({ id, label: SCORER_TEMPLATES[id].label }))} onChange={setTemplate} hint={SCORER_TEMPLATES[template].hint} />
          <Choices legend="Players" value={count} options={SCORER_COUNTS.filter((n, i) => i === 0 || s.rows.length > SCORER_COUNTS[i - 1]).map((n) => ({ id: String(n), label: `Top ${n}` }))} onChange={setCount} hint="Covers the whole competition. The official list is not split by stage. Premium shows up to eight, or five on Square." />
          <PhotoPicker players={shown.map((r) => ({ key: photoKey(r.team.id, r.name), saved: r.photo, label: `${r.name}, ${r.team.name}` }))} photos={photos} onChange={setPhotos} />
        </>
      }
      toggles={[{ label: "Season", has: Boolean(s.season), on: season, set: setSeason }]}
      notes={s.unnamed ? [{ text: `${completenessText(s.unnamed)}. The picture says so, because the order could change.`, fix: `/admin/matches/attention?period=365&competition=${record.id}&kind=scorer` }] : []}
      official={{ text: "Names and goals come from the official scorer list. Own goals and cancelled goals are not counted.", href: `/admin/matches?competition=${record.id}&status=ft`, action: "Something wrong? Correct a match" }}
      render={(base, assets) => <ScorersGraphic scorers={s} options={{ template, count: Number(count), showSeason: season, photos, ...base }} crests={assets} />}
      refresh={again}
      changed={(fresh) => fresh.draft || contentKey(fresh.scorers) !== contentKey(s)}
      onRecord={onRecord}
      fileName={(size, scale) => pngName([s.competition, "top scorers", template], size, scale)}
      subtitleHint="e.g. The race so far"
    />
  );
}
