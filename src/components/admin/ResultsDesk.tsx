"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { recordResult } from "@/lib/admin/actions/matches";
import { ASK_MAX, resultsRequest, toAsk } from "@/lib/admin/ask-text";
import { readResults, RESULTS_TEXT_MAX, type PendingResult, type ReadResults } from "@/lib/admin/results-text";
import { formatWatDateTime } from "@/lib/admin/time";
import { AskOrganisers } from "./SendMessage";
import { btn, Card, Empty, Field, inputCls, selectCls } from "./ui";

type Entry = { home: string; away: string; walkover: boolean };
const EMPTY: Entry = { home: "", away: "", walkover: false };
const LATE = 12 * 3600_000;
const PAGE = 20;

/** Every fixture waiting for a result on one screen. Each one is checked and saved on its own, through the audited result form. */
export function ResultsDesk({ rows, quiet, now }: { rows: PendingResult[]; quiet: boolean; now: number }) {
  const [source, setSource] = useState("");
  const [text, setText] = useState("");
  const [read, setRead] = useState<ReadResults | null>(null);
  const [competition, setCompetition] = useState("");
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [limit, setLimit] = useState(PAGE);
  const [checking, setChecking] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<{ id: string; text: string }[]>([]);
  const [busy, start] = useTransition();

  const done = new Set(saved.map((s) => s.id));
  const waiting = rows.filter((r) => !done.has(r.id));
  const competitions = [...new Set(waiting.map((r) => r.competition))].sort();
  const shown = waiting.filter((r) => !competitions.includes(competition) || r.competition === competition);
  const set = (id: string, patch: Partial<Entry>) => {
    setEntries((all) => ({ ...all, [id]: { ...(all[id] ?? EMPTY), ...patch } }));
    setChecking(null);
  };

  function fill() {
    const r = readResults(text, waiting);
    setRead(r);
    setLimit(Math.max(PAGE, Object.keys(r.scores).length));
    setCompetition("");
    setEntries((all) => ({ ...all, ...Object.fromEntries(Object.entries(r.scores).map(([id, s]) => [id, { home: String(s.home), away: String(s.away), walkover: false }])) }));
  }

  function save(m: PendingResult) {
    const e = entries[m.id];
    const fd = new FormData();
    for (const [k, v] of Object.entries({ match_id: m.id, kind: e.walkover ? "WALKOVER" : "RESULT", home_score: e.home, away_score: e.away, note: source.trim(), confirm: "on" })) fd.set(k, v);
    start(async () => {
      const r = await recordResult(null, fd).catch(() => null);
      setChecking(null);
      if (r?.ok) {
        setErrors((x) => ({ ...x, [m.id]: "" }));
        setSaved((s) => [{ id: m.id, text: `${m.home.short_name} ${e.home}–${e.away} ${m.away.short_name}${e.walkover ? " (walkover)" : ""}` }, ...s]);
      } else setErrors((x) => ({ ...x, [m.id]: r?.error ?? "No connection. Check the match before you try again." }));
    });
  }

  const filled = read ? Object.keys(read.scores).length : 0;
  // Scores read from the message come first, so they are easy to check.
  const order = read ? [...shown].sort((a, b) => Number(b.id in read.scores) - Number(a.id in read.scores)) : shown;
  const page = order.slice(0, limit);

  return (
    <div className="space-y-4">
      {saved.length > 0 && (
        <Card
          title={`Saved now · ${saved.length}`}
          actions={
            <Link href="/admin/matches/scorers" className={btn.secondary}>
              Name the scorers
            </Link>
          }
        >
          <ul className="space-y-1.5 text-sm">
            {saved.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{s.text}</span>
                <Link href={`/admin/matches/${s.id}`} className={btn.small}>
                  Open match
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {waiting.length === 0 ? (
        <Card>
          <Empty title="No fixture is waiting for a result" />
        </Card>
      ) : (
        <>
          <Card>
            <Field label="Where do the results come from? (public, saved with each match)" hint="e.g. “Result from the tournament chairman”. If the scorers are unknown, say so.">
              <input className={`${inputCls} text-[16px]`} maxLength={250} value={source} onChange={(e) => setSource(e.target.value)} />
            </Field>
            <div className="grid items-start gap-x-3 lg:grid-cols-2">
              <details className="mt-3 rounded-lg border border-line px-3 py-1">
                <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold lg:min-h-8">Paste a results message</summary>
                <p className="mb-2 text-sm text-ink-muted">One match per line, such as “Darul Sunah 2-1 Shonibare”. It only fills in the scores below.</p>
                <textarea aria-label="Results message" className={`${inputCls} min-h-28 text-[16px]`} maxLength={RESULTS_TEXT_MAX} value={text} onChange={(e) => setText(e.target.value)} />
                <button type="button" className={`${btn.secondary} my-2`} disabled={!text.trim()} onClick={fill}>
                  Fill in the scores
                </button>
              </details>
              {toAsk(shown).length > 0 && <AskOrganisers text={resultsRequest(shown)} count={toAsk(shown).length} max={ASK_MAX} />}
            </div>
            <div aria-live="polite" className="mt-3 text-sm empty:hidden">
              {read && (
                <>
                  <p className="font-semibold">{filled ? `${filled} score${filled === 1 ? "" : "s"} filled in below. Check each one, then save it.` : "No score could be matched to a waiting fixture."}</p>
                  {read.unread.length > 0 && (
                    <ul className="mt-1.5 list-disc pl-5 text-ink-muted">
                      {read.unread.map((u, i) => (
                        <li key={i}>
                          “{u.line}”: {u.why}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          </Card>
          <Card
            title={`Check and save · ${shown.length}`}
            description="Goals are saved without a scorer. Name the scorers afterwards."
            actions={
              competitions.length > 1 && (
                <select
                  aria-label="Competition"
                  className={`${selectCls} w-60! max-w-full`}
                  value={competitions.includes(competition) ? competition : ""}
                  onChange={(e) => {
                    setCompetition(e.target.value);
                    setLimit(PAGE);
                  }}
                >
                  <option value="">All competitions</option>
                  {competitions.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              )
            }
          >
            {!source.trim() && <p className="mb-1 text-sm font-semibold text-warn">Fill in where the results come from before saving.</p>}
            <ul className="-my-1 divide-y divide-line">
              {page.map((m) => {
                const e = entries[m.id] ?? EMPTY;
                const score = /^\d{1,2}$/.test(e.home) && /^\d{1,2}$/.test(e.away) && Number(e.home) <= 50 && Number(e.away) <= 50;
                const level = e.walkover && score && Number(e.home) === Number(e.away);
                const loud = !quiet && now - Date.parse(m.at) > LATE;
                const box = (side: "home" | "away") => (
                  <input
                    aria-label={`${m[side].name} goals`}
                    inputMode="numeric"
                    maxLength={2}
                    className={`${inputCls} w-14! px-1! text-center text-base! font-bold tabular-nums`}
                    value={e[side]}
                    onChange={(ev) => set(m.id, { [side]: ev.target.value.replace(/\D/g, "") })}
                  />
                );
                return (
                  <li key={m.id} className="py-3 lg:py-1.5">
                    <div className="grid gap-x-4 gap-y-2 xl:grid-cols-[11rem_minmax(0,1fr)_auto] xl:items-center">
                      <p className="flex flex-wrap gap-x-1.5 text-xs text-ink-muted xl:block">
                        <span className="xl:block">
                          {m.competition}
                          {m.round ? ` · ${m.round}` : ""}
                        </span>
                        <span className="tabular-nums">{formatWatDateTime(m.at)}</span>
                      </p>
                      <div className="grid max-w-xl grid-cols-[minmax(0,1fr)_auto_auto_minmax(0,1fr)] items-center gap-2 text-sm">
                        <span className="text-right font-semibold break-words">{m.home.short_name}</span>
                        {box("home")}
                        {box("away")}
                        <span className="font-semibold break-words">{m.away.short_name}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        {checking === m.id ? (
                          <>
                            <button type="button" className={btn.primary} disabled={busy} onClick={() => save(m)}>
                              {busy ? "Saving…" : `Yes, save ${e.home}–${e.away}${e.walkover ? " walkover" : ""}`}
                            </button>
                            <button type="button" className={btn.ghost} disabled={busy} onClick={() => setChecking(null)}>
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <label className="flex min-h-11 items-center gap-2 text-sm lg:min-h-0">
                              <input type="checkbox" className="size-5 accent-brand-700 lg:size-4" checked={e.walkover} onChange={(ev) => set(m.id, { walkover: ev.target.checked })} />
                              Walkover
                            </label>
                            <Link href={`/admin/matches/${m.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-fg underline lg:min-h-0">
                              Not played?
                            </Link>
                            <button type="button" className={btn.secondary} disabled={busy || !score || level || loud || source.trim().length < 3} onClick={() => setChecking(m.id)}>
                              Save result
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {m.played && (
                      <p className="mt-1 max-w-4xl text-[13px] font-semibold text-warn">
                        Already played? {m.played.home} {m.played.score} {m.played.away} was recorded for {formatWatDateTime(m.played.at)}. If this fixture was moved to that date, use “Not played?” to cancel it. Saving a score here counts a second match.
                      </p>
                    )}
                    {level && <p className="mt-1 text-sm font-semibold text-warn">A walkover needs a winner, such as 3–0.</p>}
                    <p aria-live="polite" className="mt-1 text-sm font-semibold text-loss empty:hidden">
                      {errors[m.id]}
                    </p>
                  </li>
                );
              })}
            </ul>
            {order.length > limit && (
              <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3 text-[13px] text-ink-muted">
                <button type="button" className={btn.secondary} onClick={() => setLimit((n) => n + PAGE)}>
                  Show {Math.min(PAGE, order.length - limit)} more
                </button>
                {limit} of {order.length} shown
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
