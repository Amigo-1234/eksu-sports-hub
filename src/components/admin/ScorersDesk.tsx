"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { assignEventPlayer } from "@/lib/admin/actions/matches";
import { ASK_MAX, readScorers, SCORERS_TEXT_MAX, scorersRequest, type ReadScorers } from "@/lib/admin/ask-text";
import type { OpenGoal, OpenMatch } from "@/lib/admin/scorers";
import { formatWatDateTime } from "@/lib/admin/time";
import { AskOrganisers } from "./SendMessage";
import { btn, Card, Empty, Field, inputCls, selectCls } from "./ui";

const KIND: Record<OpenGoal["kind"], string> = { GOAL: "Goal", PENALTY_GOAL: "Penalty", OWN_GOAL: "Own goal" };

/** Every goal without a named scorer. Each one is saved through the audited correction form. */
export function ScorersDesk({ matches }: { matches: OpenMatch[] }) {
  const [source, setSource] = useState("");
  const [view, setView] = useState<"open" | "unknown">(matches.some((m) => !m.unknown) ? "open" : "unknown");
  const [competition, setCompetition] = useState("");
  const [text, setText] = useState("");
  const [read, setRead] = useState<ReadScorers | null>(null);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [checking, setChecking] = useState<string | null>(null);
  const [done, setDone] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, start] = useTransition();

  // A saved goal leaves the server's list on refresh; the names saved now stay visible above.
  const left = matches.map((m) => ({ ...m, goals: m.goals.filter((g) => !done[g.id]) })).filter((m) => m.goals.length);
  const inView = left.filter((m) => m.unknown === (view === "unknown"));
  const competitions = [...new Set(inView.map((m) => m.competition))].sort();
  const shown = inView.filter((m) => !competitions.includes(competition) || m.competition === competition);
  const count = (unknown: boolean) => left.filter((m) => m.unknown === unknown).reduce((n, m) => n + m.goals.length, 0);
  const nameOf = (m: OpenMatch, g: OpenGoal) => m.players[g.side].find((p) => p.id === picked[g.id])?.name ?? "";

  const filled = read ? Object.keys(read.picks).length : 0;
  const inReply = (m: OpenMatch) => m.goals.some((g) => read?.picks[g.id]);
  // Matches named in the reply come first, so they are easy to check.
  const order = read ? [...shown].sort((a, b) => Number(inReply(b)) - Number(inReply(a))) : shown;

  function fill() {
    const r = readScorers(text, left);
    setRead(r);
    setPicked((p) => ({ ...p, ...r.picks }));
    setChecking(null);
    setCompetition("");
    const hit = left.filter((m) => m.goals.some((g) => r.picks[g.id]));
    if (hit.length) setView(hit.some((m) => !m.unknown) ? "open" : "unknown");
  }

  function save(m: OpenMatch, goals: OpenGoal[]) {
    start(async () => {
      setErrors((x) => ({ ...x, [m.id]: "" }));
      // One at a time: each is its own audited correction, and a failure stops the rest.
      for (const g of goals) {
        const fd = new FormData();
        for (const [k, v] of Object.entries({ match_id: m.id, event_id: g.id, player_id: picked[g.id], reason: source.trim() })) fd.set(k, v);
        const r = await assignEventPlayer(null, fd).catch(() => null);
        if (!r?.ok) {
          setErrors((x) => ({ ...x, [m.id]: `${nameOf(m, g)}, ${g.minute}: ${r?.error ?? "No connection. Check the match before you try again."}` }));
          break;
        }
        setDone((d) => ({ ...d, [g.id]: `${nameOf(m, g)} (${m[g.side].name}), ${m.home.name} ${m.score.home}–${m.score.away} ${m.away.name}` }));
      }
      setChecking(null);
    });
  }

  const saved = Object.entries(done);
  return (
    <div className="space-y-4">
      {saved.length > 0 && (
        <Card title={`Saved now · ${saved.length}`}>
          <ul className="space-y-1 text-sm">
            {saved.map(([id, text]) => (
              <li key={id} className="break-words">
                {text}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {!left.length ? (
        <Card>
          <Empty title="Every recorded goal has a named scorer" />
        </Card>
      ) : (
        <>
          <Card title="1. How do you know the scorers?">
            <Field label="Source (private, kept in the audit log)" hint="e.g. “Confirmed with the team captain” or “From the match video”">
              <input className={`${inputCls} text-[16px]`} maxLength={300} value={source} onChange={(e) => setSource(e.target.value)} />
            </Field>
          </Card>
          <Card title="2. Paste a reply (optional)" description="The message from “Ask someone for these” below, filled in and sent back. It only fills in the names.">
            <textarea aria-label="Scorers reply" className={`${inputCls} min-h-28 text-[16px]`} maxLength={SCORERS_TEXT_MAX} value={text} onChange={(e) => setText(e.target.value)} />
            <button type="button" className={`${btn.secondary} mt-3`} disabled={busy || !text.trim()} onClick={fill}>
              Fill in the names
            </button>
            <div aria-live="polite" className="mt-3 text-sm empty:hidden">
              {read && (
                <>
                  <p className="font-semibold">
                    {filled ? `${filled} scorer${filled === 1 ? "" : "s"} filled in below. Check each one, then save it.` : "No name could be matched to a goal."}
                    {new Set(left.filter(inReply).map((m) => m.unknown)).size > 1 ? " Some are under “Reported as unknown”." : ""}
                  </p>
                  {read.unread.length > 0 && (
                    <ul className="mt-1.5 list-disc pl-5 text-ink-muted">
                      {read.unread.map((u, i) => (
                        <li key={i} className="break-words">
                          “{u.line}”: {u.why}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          </Card>
          <Card title="3. Choose and save" description="Leave a goal empty when you are not sure. The score never changes here. If a goal was really an own goal, correct it on the match page.">
            <nav aria-label="Which goals" className="flex flex-wrap gap-2">
              {(["open", "unknown"] as const).map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => { setView(v); setCompetition(""); }} className={view === v ? `${btn.small} border-brand-700! bg-brand-700! text-white!` : btn.small}>
                  {v === "open" ? "To name" : "Reported as unknown"} · {count(v === "unknown")}
                </button>
              ))}
            </nav>
            {competitions.length > 1 && (
              <div className="mt-3">
                <Field label="Competition">
                  <select className={selectCls} value={competition} onChange={(e) => setCompetition(e.target.value)}>
                    <option value="">All</option>
                    {competitions.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
              </div>
            )}
            {shown.length > 0 && <AskOrganisers text={scorersRequest(shown)} count={shown.length} max={ASK_MAX} />}
            {!shown.length && <div className="mt-4"><Empty title="Nothing here" /></div>}
            <ul className="mt-2 divide-y divide-line">
              {order.map((m) => {
                const ready = m.goals.filter((g) => picked[g.id]);
                const empty = [...new Set(m.goals.map((g) => g.side))].filter((s) => !m.players[s].length);
                return (
                  <li key={m.id} className="py-4">
                    <Link href={`/admin/matches/${m.id}#events`} className="font-bold break-words hover:underline">
                      {m.home.name} {m.score.home}–{m.score.away} {m.away.name}
                    </Link>
                    <p className="text-xs text-ink-muted">
                      {m.competition} · {formatWatDateTime(m.at)}
                    </p>
                    <div className="mt-2 grid max-w-2xl gap-3">
                      {m.goals.map((g, i) => (
                        <Field key={g.id} scope={g.id} label={`${i + 1}. ${KIND[g.kind]}, ${m[g.side].name}, ${g.minute}`} hint={g.standIn ? `Now credited to “${g.standIn}”` : undefined}>
                          <select className={`${selectCls} text-[16px]`} disabled={busy || !m.players[g.side].length} value={picked[g.id] ?? ""} onChange={(e) => { setPicked((p) => ({ ...p, [g.id]: e.target.value })); setChecking(null); }}>
                            <option value="">Not known</option>
                            {m.players[g.side].map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.shirt} {p.name}
                              </option>
                            ))}
                          </select>
                        </Field>
                      ))}
                    </div>
                    {empty.map((s) => (
                      <p key={s} className="mt-2 text-sm text-warn">
                        {m[s].name} has no named players for this match.{" "}
                        <Link href={`/admin/squads?team=${m[s].id}`} className="font-semibold underline">
                          Open the squad
                        </Link>
                      </p>
                    ))}
                    {checking === m.id && ready.length ? (
                      <div className="mt-3 max-w-2xl rounded-lg border border-line bg-subtle p-3 text-sm">
                        <ul className="space-y-0.5 font-semibold">
                          {ready.map((g) => (
                            <li key={g.id} className="break-words">
                              {g.minute} {nameOf(m, g)} ({m[g.side].name}){g.kind === "OWN_GOAL" ? ", own goal" : ""}
                            </li>
                          ))}
                        </ul>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button type="button" className={btn.primary} disabled={busy} onClick={() => save(m, ready)}>
                            {busy ? "Saving…" : "Yes, these are correct"}
                          </button>
                          <button type="button" className={btn.ghost} disabled={busy} onClick={() => setChecking(null)}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button type="button" className={`${btn.secondary} mt-3`} disabled={busy || !ready.length || source.trim().length < 3} onClick={() => setChecking(m.id)}>
                        {ready.length > 1 ? `Save ${ready.length} scorers` : "Save scorer"}
                      </button>
                    )}
                    {ready.length > 0 && source.trim().length < 3 && <p className="mt-1 text-sm font-semibold text-warn">Fill in the source above first.</p>}
                    <p aria-live="polite" className="mt-1 text-sm font-semibold text-loss empty:hidden">
                      {errors[m.id]}
                    </p>
                  </li>
                );
              })}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}
