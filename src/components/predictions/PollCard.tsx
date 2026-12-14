"use client";

import { ChartIcon } from "@/components/ui/icons";
import { useState } from "react";
import { percentages, type FanPoll } from "@/lib/fan/league";

/** A fan poll: tap an answer (one vote, final), then see the results. Opinion only. */
export function PollCard({ poll: initial }: { poll: FanPoll }) {
  const [poll, setPoll] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const showResults = poll.mine != null || poll.status === "CLOSED";
  const pct = percentages(poll.options.map((o) => o.votes));
  const top = Math.max(...poll.options.map((o) => o.votes));

  async function vote(optionId: string) {
    setBusy(optionId);
    setError(null);
    try {
      const res = await fetch("/api/fan/league", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "vote", poll_id: poll.id, option_id: optionId }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? "Could not save your vote. Try again.");
      else setPoll(data as FanPoll);
    } catch {
      setError("You're offline. Try again when you're connected.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className="rounded-card border border-line bg-surface p-4 shadow-card">
      <p className="text-[11px] font-extrabold tracking-wide text-brand-fg uppercase"><span className="inline-flex items-center gap-1.5"><ChartIcon size={13} />{poll.status === "OPEN" ? "Fan poll" : "Poll closed"}</span></p>
      <h3 className="mt-1 font-display text-lg leading-tight font-extrabold">{poll.question}</h3>
      <ul className="mt-3 space-y-2">
        {poll.options.map((o, i) =>
          showResults ? (
            <li key={o.id} className="relative overflow-hidden rounded-lg border border-line">
              <span className={`absolute inset-y-0 left-0 transition-[width] duration-700 ${o.votes === top && top > 0 ? "bg-brand-200" : "bg-subtle"}`} style={{ width: `${pct[i]}%` }} aria-hidden="true" />
              <span className="relative flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="font-bold">
                  {o.label}
                  {poll.mine === o.id && <span className="ml-1.5 text-[10px] font-extrabold text-brand-fg uppercase">Your vote</span>}
                </span>
                <span className="font-extrabold tabular-nums">{pct[i]}%</span>
              </span>
            </li>
          ) : (
            <li key={o.id}>
              <button
                type="button"
                disabled={busy != null}
                onClick={() => vote(o.id)}
                className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2.5 text-left text-sm font-bold transition hover:border-brand-500 hover:bg-brand-50 active:scale-[0.99] disabled:opacity-60"
              >
                {busy === o.id ? "Voting…" : o.label}
              </button>
            </li>
          ),
        )}
      </ul>
      <p className="mt-2 text-xs text-ink-faint">
        {poll.total} {poll.total === 1 ? "vote" : "votes"} · {showResults ? "Just for fun — not a prediction or a result." : "One vote each. Results show after you vote."}
      </p>
      {error && (
        <p role="alert" className="mt-1 text-sm font-semibold text-live">
          {error}
        </p>
      )}
    </article>
  );
}
