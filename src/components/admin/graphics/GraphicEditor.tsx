"use client";

import { useState } from "react";
import {
  availableTemplates, defaultOptions, graphicFileName, graphicNotes, graphicScorers, recordKey, TEMPLATES, type GraphicMatch, type GraphicOptions, type TemplateId,
} from "@/lib/graphics/match-graphic";
import { MatchGraphic } from "./MatchGraphic";
import { Blocked, Choices, StudioShell, type Refresh, type Toggle } from "./StudioShell";

/** Matchday, fixture, half-time and result graphics. Teams, score, scorers, date and ground cannot be typed. */
export function GraphicEditor({ match, refresh, onRecord }: { match: GraphicMatch; refresh: Refresh<GraphicMatch>; onRecord: (m: GraphicMatch) => void }) {
  const { templates, why } = availableTemplates(match.facts);
  const [o, setO] = useState<GraphicOptions>(() => defaultOptions(templates[0] ?? "matchday"));
  const page = `/admin/matches/${match.id}`;
  if (!templates.length) return <Blocked why={why ?? ""} href={page} action="Open the match" />;

  const template = templates.includes(o.template) ? o.template : templates[0];
  const options: GraphicOptions = { ...o, template, heading: template === o.template ? o.heading : TEMPLATES[template].heading };
  const set = (patch: Partial<GraphicOptions>) => setO((prev) => ({ ...prev, ...patch }));
  const scorers = graphicScorers(match.facts);
  const f = match.facts;
  const toggle = (key: "showCompetition" | "showDate" | "showVenue" | "showScorers", label: string, has = true): Toggle => ({ label, has, on: o[key], set: (on) => set({ [key]: on }) });

  return (
    <StudioShell<GraphicMatch>
      label={`${TEMPLATES[template].label} graphic: ${f.home} v ${f.away}`}
      assets={[match.home, match.away].flatMap((t) => (t.crest ? [{ src: t.crest, owner: t.name }] : []))}
      controls={
        <>
          <Choices<TemplateId> legend="Design" value={template} options={templates.map((id) => ({ id, label: TEMPLATES[id].label }))} onChange={(id) => set({ template: id, heading: TEMPLATES[id].heading })} hint={TEMPLATES[template].hint} />
          {TEMPLATES[template].headings.length > 0 && (
            <Choices legend="Heading" value={options.heading} options={[...TEMPLATES[template].headings.map((h) => ({ id: h as string, label: h })), { id: "", label: "None" }]} onChange={(heading) => set({ heading })} />
          )}
        </>
      }
      toggles={[
        toggle("showCompetition", "Competition"),
        toggle("showDate", f.status === "SCHEDULED" ? "Date and kick-off" : "Date"),
        toggle("showVenue", "Venue", Boolean(f.venue)),
        ...(template === "fulltime" || template === "premium" ? [toggle("showScorers", "Scorers", scorers.home.length + scorers.away.length > 0)] : []),
      ]}
      notes={graphicNotes(match)}
      official={{ text: "Teams, score, scorers, date and venue come from the official record and cannot be changed here.", href: `${page}${f.status === "SCHEDULED" ? "#fixture" : "#events"}`, action: "Something wrong? Correct the match" }}
      render={(base, assets) => <MatchGraphic match={match} options={{ ...options, ...base }} crests={assets} />}
      refresh={refresh}
      changed={(fresh) => recordKey(fresh) !== recordKey(match)}
      onRecord={onRecord}
      fileName={(size, scale) => graphicFileName(match, { ...options, size }, scale)}
    />
  );
}
