"use client";

import { useState, useTransition } from "react";
import { rescheduleMatch, setMatchOutcome } from "@/lib/admin/actions/matches";
import { checkDates, upTo, type BookedMatch, type BreakMatch } from "@/lib/admin/league-break";
import { formatWatDateTime } from "@/lib/admin/time";
import type { ActionState } from "@/lib/admin/types";
import { btn, Card, Empty, Field, inputCls } from "./ui";

const OFFLINE = "No connection. Check the match before you try again.";
const name = (m: BreakMatch) => `${m.home.name} v ${m.away.name}`;

/** Postpone several matches, then give them new dates. Each match is saved on its own, through the audited forms. */
export function BreakDesk({ rows, booked, now }: { rows: BreakMatch[]; booked: BookedMatch[]; now: number }) {
  const [reason, setReason] = useState("");
  const [until, setUntil] = useState("");
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [word, setWord] = useState("");
  const [asking, setAsking] = useState<"" | "postpone" | "dates">("");
  const [dates, setDates] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  const open = rows.filter((m) => m.status === "SCHEDULED");
  const ahead = open.filter((m) => Date.parse(m.at) > now);
  const overdue = open.filter((m) => Date.parse(m.at) <= now);
  const postponed = rows.filter((m) => m.status === "POSTPONED");
  const chosen = open.filter((m) => picked[m.id]);
  const chosenAhead = chosen.filter((m) => Date.parse(m.at) > now).length;
  const checks = checkDates(postponed, dates, booked, now);
  const dated = postponed.filter((m) => checks[m.id]);
  const blocked = dated.some((m) => checks[m.id].error);

  /** One match at a time; the first failure stops the rest, so nothing is saved without being seen. */
  function run(list: BreakMatch[], send: (m: BreakMatch, fd: FormData) => Promise<ActionState>, done: (m: BreakMatch) => string) {
    start(async () => {
      setError("");
      for (const m of list) {
        const fd = new FormData();
        fd.set("match_id", m.id);
        const r = await send(m, fd).catch(() => null);
        if (!r?.ok) {
          setError(`${name(m)}: ${r?.error ?? OFFLINE}${list.length > 1 ? " The matches after it were not changed." : ""}`);
          break;
        }
        setLog((l) => [...l, done(m)]);
        setPicked((p) => ({ ...p, [m.id]: false }));
        setDates((d) => ({ ...d, [m.id]: "" }));
      }
      setAsking("");
      setWord("");
    });
  }
  const postpone = () =>
    run(
      chosen,
      (_, fd) => {
        fd.set("status", "POSTPONED");
        fd.set("reason", reason.trim());
        fd.set("confirm", word);
        return setMatchOutcome(null, fd);
      },
      (m) => `Postponed: ${name(m)}`,
    );
  const reschedule = () =>
    run(
      dated,
      (m, fd) => {
        fd.set("scheduled_at", dates[m.id]);
        fd.set("reason", note.trim());
        return rescheduleMatch(null, fd);
      },
      (m) => `New date: ${name(m)}, ${formatWatDateTime(checks[m.id].iso)}`,
    );

  const pick = (m: BreakMatch) => (
    <li key={m.id}>
      <label className="flex min-h-11 items-start gap-3 py-2.5">
        <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand-700" disabled={busy} checked={Boolean(picked[m.id])} onChange={(e) => { setPicked((p) => ({ ...p, [m.id]: e.target.checked })); setAsking(""); }} />
        <span className="min-w-0">
          <span className="block font-bold break-words">{name(m)}</span>
          <span className="block text-xs text-ink-muted">
            {m.round ? `${m.round} · ` : ""}
            {formatWatDateTime(m.at)}
          </span>
        </span>
      </label>
    </li>
  );

  return (
    <div className="space-y-6">
      <div aria-live="polite" className="space-y-3 empty:hidden">
        {error && <p className="rounded-lg border border-loss/30 bg-live-soft/30 p-3 text-sm font-semibold text-loss">{error}</p>}
        {log.length > 0 && (
          <Card title={`Saved now · ${log.length}`}>
            <ul className="space-y-1 text-sm">
              {log.map((t, i) => (
                <li key={i} className="break-words">
                  {t}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      <Card title="Postpone matches" description="Choose the matches that will not be played on their date. They keep their place in the competition and wait for a new date.">
        {!open.length ? (
          <Empty title="No match is waiting to be played" />
        ) : (
          <>
            {ahead.length > 0 && (
              <>
                <div className="flex flex-wrap items-end gap-3">
                  <Field label="Choose every match up to" className="min-w-0 flex-1 basis-48">
                    <input type="date" className={inputCls} value={until} onChange={(e) => setUntil(e.target.value)} />
                  </Field>
                  <button type="button" className={btn.secondary} disabled={!until || busy} onClick={() => { setPicked((p) => ({ ...p, ...Object.fromEntries(ahead.map((m) => [m.id, false])), ...Object.fromEntries(upTo(rows, until, now).map((x) => [x, true])) })); setAsking(""); }}>
                    Choose
                  </button>
                </div>
                <h3 className="mt-5 text-sm font-extrabold">Still to come · {ahead.length}</h3>
                <ul className="divide-y divide-line">{ahead.map(pick)}</ul>
              </>
            )}
            {overdue.length > 0 && (
              <details className="mt-4 rounded-lg border border-line px-3">
                <summary className="min-h-11 cursor-pointer content-center text-sm font-extrabold">Date has passed, no result · {overdue.length}</summary>
                <p className="text-sm text-ink-muted">Choose one only if you know it was not played. If it was played, enter the result instead.</p>
                <ul className="divide-y divide-line">{overdue.map(pick)}</ul>
              </details>
            )}
            <div className="mt-5">
              <Field label="Reason (public, shown on each match page)" hint="e.g. “League on New Year break. New date to be announced.”">
                <input className={`${inputCls} text-[16px]`} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
            </div>
            {asking === "postpone" && chosen.length ? (
              <div className="mt-4 rounded-lg border border-line bg-subtle p-3 text-sm">
                <p className="font-bold">Postpone {chosen.length === 1 ? "this match" : `these ${chosen.length} matches`}?</p>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                  {chosen.map((m) => (
                    <li key={m.id} className="break-words">
                      {name(m)}, {formatWatDateTime(m.at)}
                    </li>
                  ))}
                </ul>
                {chosenAhead > 0 && <p className="mt-2 font-semibold text-warn">Fans who follow these matches or teams may get an alert for each of the {chosenAhead === 1 ? "match" : `${chosenAhead} matches`} still to come.</p>}
                <div className="mt-3 max-w-xs">
                  <Field label="Type POSTPONED to confirm">
                    <input className={`${inputCls} text-[16px]`} autoCapitalize="characters" autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} />
                  </Field>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={btn.primary} disabled={busy || word.trim().toUpperCase() !== "POSTPONED"} onClick={postpone}>
                    {busy ? "Saving…" : `Postpone ${chosen.length}`}
                  </button>
                  <button type="button" className={btn.ghost} disabled={busy} onClick={() => setAsking("")}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className={`${btn.primary} mt-4`} disabled={busy || !chosen.length || reason.trim().length < 3} onClick={() => setAsking("postpone")}>
                {chosen.length ? `Postpone ${chosen.length} match${chosen.length === 1 ? "" : "es"}` : "Postpone"}
              </button>
            )}
            {chosen.length > 0 && reason.trim().length < 3 && <p className="mt-2 text-sm font-semibold text-warn">Write the reason first.</p>}
          </>
        )}
      </Card>

      <Card title={`Set new dates · ${postponed.length}`} description="Fill in the dates you have. The others stay postponed. All times are campus time (WAT).">
        {!postponed.length ? (
          <Empty title="No match is postponed" />
        ) : (
          <>
            <ul className="divide-y divide-line">
              {postponed.map((m) => (
                <li key={m.id} className="grid gap-2 py-3 md:grid-cols-[minmax(0,1fr)_16rem] md:items-start md:gap-4">
                  <div className="min-w-0">
                    <p className="font-bold break-words">{name(m)}</p>
                    <p className="text-xs break-words text-ink-muted">
                      {m.round ? `${m.round} · ` : ""}was {formatWatDateTime(m.at)}
                      {m.note ? ` · ${m.note}` : ""}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <input type="datetime-local" aria-label={`New date for ${name(m)}`} className={`${inputCls} text-[16px]`} disabled={busy} value={dates[m.id] ?? ""} onChange={(e) => { setDates((d) => ({ ...d, [m.id]: e.target.value })); setAsking(""); }} />
                    {checks[m.id]?.error && <p className="mt-1 text-sm font-semibold text-loss">{checks[m.id].error}</p>}
                    {checks[m.id]?.warnings.map((w) => (
                      <p key={w} className="mt-1 text-sm font-semibold break-words text-warn">
                        {w}
                      </p>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-4">
              <Field label="Note (public, optional)" hint="It replaces the reason for the postponement.">
                <input className={`${inputCls} text-[16px]`} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
            </div>
            {asking === "dates" && dated.length && !blocked ? (
              <div className="mt-4 rounded-lg border border-line bg-subtle p-3 text-sm">
                <p className="font-bold">Are these dates correct?</p>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                  {dated.map((m) => (
                    <li key={m.id} className="break-words">
                      {name(m)}: {formatWatDateTime(checks[m.id].iso)}
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={btn.primary} disabled={busy} onClick={reschedule}>
                    {busy ? "Saving…" : "Yes, save"}
                  </button>
                  <button type="button" className={btn.ghost} disabled={busy} onClick={() => setAsking("")}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className={`${btn.primary} mt-4`} disabled={busy || !dated.length || blocked} onClick={() => setAsking("dates")}>
                {dated.length ? `Save ${dated.length} new date${dated.length === 1 ? "" : "s"}` : "Save new dates"}
              </button>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
