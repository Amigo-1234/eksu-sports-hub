"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { importFixtures } from "@/lib/admin/actions/matches";
import { checkRows, FIXTURE_TEXT_MAX, parseFixtureText, toImportRows, type ExistingFixture, type ImportRow, type WrittenFixture } from "@/lib/admin/fixture-import";
import { matchName } from "@/lib/name-match";
import type { CompetitionOption, TeamRef } from "@/lib/admin/types";
import { ActionForm, Submit } from "./ActionForm";
import { PictureReader } from "./PictureReader";
import { btn, Card, Field, inputCls, selectCls } from "./ui";

type Venue = { id: string; name: string; short_name: string };

/** Paste a message or read a poster, check every fixture, then add them all. */
export function FixtureImport({ competitions, teams, venues, existing, preset, now, pictures }: { competitions: CompetitionOption[]; teams: TeamRef[]; venues: Venue[]; existing: ExistingFixture[]; preset: string; now: number; pictures: boolean }) {
  const [compId, setCompId] = useState(preset);
  const [stageId, setStageId] = useState(competitions.find((c) => c.id === preset)?.stages[0]?.id ?? "");
  const [text, setText] = useState("");
  const [written, setWritten] = useState<WrittenFixture[] | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [info, setInfo] = useState<string | null>(null);
  const [other, setOther] = useState<string[]>([]);
  const [saved, setSaved] = useState<string | null>(null);

  const comp = competitions.find((c) => c.id === compId);
  const entered = useMemo(() => teams.filter((t) => comp?.teamIds.includes(t.id)), [teams, comp]);
  const read = (w: WrittenFixture[], c = comp) => setRows(toImportRows(w, { teams: teams.filter((t) => c?.teamIds.includes(t.id)), venues, now }));

  function choose(id: string) {
    const c = competitions.find((x) => x.id === id);
    setCompId(id);
    setStageId(c?.stages[0]?.id ?? "");
    if (written) read(written, c);
  }
  function show(w: WrittenFixture[], extra: { other?: string[]; info?: string | null }) {
    setSaved(null);
    setOther(extra.other ?? []);
    if (!w.length) {
      setWritten(null);
      setInfo("No fixtures found. Write each match as “Team A vs Team B”, with its date and time.");
      return;
    }
    setInfo(extra.info ?? null);
    setWritten(w);
    read(w);
  }
  function fromPicture(d: { competition: string; fixtures: WrittenFixture[]; mock: boolean }) {
    // The printed competition name is only ever a suggestion: the admin chooses.
    const m = d.competition ? matchName(d.competition, competitions) : null;
    const hint = m?.id && m.id !== compId ? `The picture says “${d.competition}”. Check you chose the right competition.` : null;
    show(d.fixtures, { info: [d.mock ? "Mock mode: these are test rows, not your picture." : null, hint].filter(Boolean).join(" ") || null });
  }

  const checks = checkRows(rows, compId, existing);
  const chosen = rows.filter((r) => r.include);
  const blocked = checks.filter((c) => c.stop.length).length;
  const set = (i: number, patch: Partial<ImportRow>) => setRows((all) => all.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <div className="space-y-6">
      <Card title="1. Competition">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Competition">
            <select value={compId} onChange={(e) => choose(e.target.value)} className={selectCls}>
              <option value="">Choose the competition</option>
              {competitions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.season})
                </option>
              ))}
            </select>
          </Field>
          {comp && comp.stages.length > 0 && (
            <Field label="Stage" hint="Groups are filled in when both teams are in the same one.">
              <select value={stageId} onChange={(e) => setStageId(e.target.value)} className={selectCls}>
                <option value="">None</option>
                {comp.stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        {comp && entered.length < 2 && <p role="alert" className="mt-3 text-sm font-semibold text-warn">Fewer than two teams are entered in this competition. Enter them on the competition page first.</p>}
      </Card>

      {comp && (
        <Card title="2. The fixtures" description="Paste the message as you received it. Dates and times are campus time (WAT).">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={FIXTURE_TEXT_MAX}
            rows={6}
            aria-label="Fixtures message"
            className={`${inputCls} h-auto py-2`}
            placeholder={"Matchday 2, Saturday 9 January\nVenue: EKSU Pitch\nTeam A vs Team B 2pm\nTeam C vs Team D 4pm"}
          />
          <div className="mt-3 flex flex-wrap items-start gap-2">
            <button
              type="button"
              className={btn.primary}
              disabled={!text.trim()}
              onClick={() => {
                const out = parseFixtureText(text);
                show(out.fixtures, { other: out.other });
              }}
            >
              Read the message
            </button>
            {pictures && <PictureReader<{ competition: string; fixtures: WrittenFixture[] }> kind="fixtures" label="Read a poster or screenshot" onRead={fromPicture} />}
          </div>
          {info && <p role="status" className="mt-3 text-sm font-semibold text-warn">{info}</p>}
          {saved && (
            <p role="status" className="mt-3 rounded-lg border border-win/40 bg-win/10 px-3 py-2 text-sm font-semibold text-win">
              {saved}{" "}
              <Link href={`/admin/matches?competition=${compId}`} className="underline">
                See the fixtures
              </Link>
            </p>
          )}
        </Card>
      )}

      {comp && written && (
        <Card title="3. Check and add" description="Nothing is saved until you press the button below.">
          <ActionForm
            action={importFixtures}
            onDone={(s) => {
              if (!s.ok) return;
              setSaved(s.message ?? "Fixtures added.");
              setWritten(null);
              setRows([]);
              setText("");
              setOther([]);
            }}
          >
            <input type="hidden" name="competition_id" value={compId} />
            <input type="hidden" name="stage_id" value={stageId} />
            <input type="hidden" name="rows" value={JSON.stringify(chosen.map(({ homeId, awayId, venueId, date, time, round }) => ({ homeId, awayId, venueId, date, time, round })))} />
            <ul className="space-y-3">
              {rows.map((r, i) => (
                <Row key={i} n={i + 1} r={r} check={checks[i]} teams={entered} venues={venues} set={(p) => set(i, p)} />
              ))}
            </ul>
            {other.length > 0 && <p className="mt-3 text-xs text-ink-muted">Lines not used: {other.slice(0, 8).join(" · ")}</p>}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Submit className={btn.primary} pendingLabel="Adding fixtures…" disabled={blocked > 0 || chosen.length === 0}>
                Add {chosen.length} fixture{chosen.length === 1 ? "" : "s"}
              </Submit>
              {blocked > 0 && (
                <span className="text-sm font-semibold text-loss">
                  {blocked} still need{blocked === 1 ? "s" : ""} a fix, or untick {blocked === 1 ? "it" : "them"}.
                </span>
              )}
            </div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}

function Row({ n, r, check, teams, venues, set }: { n: number; r: ImportRow; check: { stop: string[]; warn: string[] }; teams: TeamRef[]; venues: Venue[]; set: (p: Partial<ImportRow>) => void }) {
  const w = r.written;
  const team = (key: "homeId" | "awayId", label: string) => (
    <Field label={label}>
      <select value={r[key]} onChange={(e) => set({ [key]: e.target.value })} aria-invalid={!r[key] || undefined} className={selectCls}>
        <option value="">Choose a team</option>
        {teams.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
    </Field>
  );
  return (
    <li className={`rounded-xl border p-3 ${!r.include ? "border-line opacity-60" : check.stop.length ? "border-loss/50" : "border-line"}`}>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={r.include} onChange={(e) => set({ include: e.target.checked })} className="mt-0.5 size-4 accent-brand-700" aria-label={`Add fixture ${n}`} />
        <span className="min-w-0 text-ink-muted [overflow-wrap:anywhere]">
          <b className="text-ink">{n}.</b> Written: {w.home} v {w.away}
          {[w.date, w.time, w.venue].filter(Boolean).map((x) => `, ${x}`)}
        </span>
      </label>
      {r.include && (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {team("homeId", "Home team")}
            {team("awayId", "Away team")}
            <Field label="Matchday / round">
              <input value={r.round} maxLength={60} onChange={(e) => set({ round: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Date">
              <input type="date" value={r.date} aria-invalid={!r.date || undefined} onChange={(e) => set({ date: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Kick-off (WAT)">
              <input type="time" value={r.time} aria-invalid={!r.time || undefined} onChange={(e) => set({ time: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Venue">
              <select value={r.venueId} onChange={(e) => set({ venueId: e.target.value })} className={selectCls}>
                <option value="">To be confirmed</option>
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {check.stop.length > 0 && <p className="mt-2 text-sm font-semibold text-loss">{check.stop.join(" ")}</p>}
          {[...r.notes, ...check.warn].length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-sm text-warn">
              {[...r.notes, ...check.warn].map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
        </>
      )}
    </li>
  );
}
