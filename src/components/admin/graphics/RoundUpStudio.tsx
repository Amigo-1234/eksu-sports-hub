"use client";

import { useState, useTransition } from "react";
import { freshRoundUp } from "@/lib/admin/actions/graphics";
import { pngName, type SizeId } from "@/lib/graphics/match-graphic";
import { contentKey } from "@/lib/graphics/records";
import { PER_PICTURE, PERIODS, picturesOf, type PeriodId, type RoundUp } from "@/lib/graphics/round-up";
import { selectCls } from "../ui";
import { RoundUpGraphic } from "./RoundUpGraphic";
import { Blocked, Choices, StudioShell } from "./StudioShell";

const TITLES: Record<PeriodId, string> = { "last-weekend": "Weekend results", "last-7": "Results", "next-weekend": "Weekend fixtures", "next-7": "Fixtures" };

/** Results or fixtures of a weekend or week. Matches can be left out, never typed. */
export function RoundUpStudio({ initial, refresh = freshRoundUp }: { initial: RoundUp; refresh?: typeof freshRoundUp }) {
  const [record, setRecord] = useState(initial);
  const [competition, setCompetition] = useState("");
  const [off, setOff] = useState<Set<string>>(new Set());
  const [picture, setPicture] = useState("0");
  const [size, setSize] = useState<SizeId>("portrait");
  const [error, setError] = useState("");
  const [loading, start] = useTransition();

  function period(id: PeriodId) {
    start(async () => {
      const r = await refresh(id).catch(() => null);
      if (!r?.ok) return setError(r?.error ?? "No connection. Try again.");
      setError("");
      setRecord(r.record);
      setCompetition("");
      setOff(new Set());
      setPicture("0");
    });
  }
  const results = PERIODS[record.period].kind === "results";
  const competitions = [...new Map(record.matches.map((m) => [m.competitionId, m.competition])).entries()];
  const inScope = record.matches.filter((m) => !competition || m.competitionId === competition);
  const chosen = inScope.filter((m) => !off.has(m.id));
  const pictures = picturesOf(chosen, PER_PICTURE[size]);
  const at = Math.min(Number(picture), pictures.length - 1);
  const missing = record.missing.filter((m) => !competition || m.competitionId === competition).length;
  const missingText = `${missing} match${missing === 1 ? "" : "es"} in this period ${missing === 1 ? "has" : "have"} no result`;

  const pick = (
    <>
      <Choices<PeriodId> legend="Period" value={record.period} options={(Object.keys(PERIODS) as PeriodId[]).map((id) => ({ id, label: PERIODS[id].label }))} onChange={period} hint={loading ? "Loading…" : record.range} />
      <p aria-live="polite" className="text-sm font-semibold text-loss empty:hidden">{error}</p>
      {competitions.length > 1 && (
        <label className="block text-sm font-bold">
          Competition
          <select className={`${selectCls} mt-1.5 font-normal`} value={competition} onChange={(e) => { setCompetition(e.target.value); setPicture("0"); }}>
            <option value="">All</option>
            {competitions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      )}
      {inScope.length > 0 && (
        <details className="rounded-xl border border-line">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-bold">Matches · {chosen.length} of {inScope.length}</summary>
          <ul className="divide-y divide-line border-t border-line px-3">
            {inScope.map((m) => (
              <li key={m.id}>
                <label className="flex min-h-11 items-center gap-3 py-1.5 text-sm">
                  <input type="checkbox" className="size-5 shrink-0 accent-brand-700" checked={!off.has(m.id)} onChange={() => setOff((s) => { const n = new Set(s); if (!n.delete(m.id)) n.add(m.id); return n; })} />
                  <span className="min-w-0 break-words">{m.home.name} {m.score ? `${m.score.home}–${m.score.away}` : "v"} {m.away.name}, {m.day}</span>
                </label>
              </li>
            ))}
          </ul>
        </details>
      )}
      {pictures.length > 1 && <Choices legend="Picture" value={String(at)} options={pictures.map((_, i) => ({ id: String(i), label: `${i + 1} of ${pictures.length}` }))} onChange={setPicture} hint={`${chosen.length} matches need ${pictures.length} pictures at this size. Create each one.`} />}
    </>
  );
  if (!chosen.length)
    return (
      <div className="space-y-5">
        {pick}
        <Blocked
          why={inScope.length ? "Choose at least one match." : results ? (missing ? `${missingText}, and no other match was finished.` : "No match was finished in this period.") : "No fixture is planned in this period."}
          href={results && missing ? "/admin/matches/results" : "/admin/matches"}
          action={results && missing ? "Enter missing results" : "Open fixtures"}
        />
      </div>
    );
  return (
    <StudioShell<RoundUp>
      label={`${TITLES[record.period]}, ${record.range}`}
      assets={chosen.flatMap((m) => [m.home, m.away]).flatMap((t) => (t.crest ? [{ src: t.crest, owner: t.name }] : []))}
      controls={pick}
      toggles={[]}
      onSize={setSize}
      notes={[...(missing ? [{ text: `${missingText}, so ${missing === 1 ? "it is" : "they are"} left out.`, fix: "/admin/matches/results" }] : []), ...(off.size ? [{ text: "Some matches are left out. The title should not suggest these are all of them.", fix: null }] : [])]}
      official={{ text: "Teams, scores and times come from the official record and cannot be changed here.", href: "/admin/matches", action: "Something wrong? Correct a match" }}
      render={(base, assets) => <RoundUpGraphic matches={pictures[at]} options={{ ...base, title: TITLES[record.period], range: record.range, asOf: record.asOf, page: pictures.length > 1 ? `Picture ${at + 1} of ${pictures.length}` : "" }} crests={assets} />}
      refresh={() => refresh(record.period)}
      changed={(fresh) => contentKey(fresh) !== contentKey(record)}
      onRecord={setRecord}
      fileName={(s, scale) => pngName([TITLES[record.period], record.range, ...(pictures.length > 1 ? [String(at + 1)] : [])], s, scale)}
      subtitleHint="e.g. Follow every match with us"
    />
  );
}
