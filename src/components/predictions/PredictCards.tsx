"use client";

import { useEffect, useState } from "react";
import { NameForm } from "@/components/fan/NameForm";
import { TeamCrest } from "@/components/team/TeamCrest";
import { CheckIcon, ClockIcon, UsersIcon } from "@/components/ui/icons";
import type { Team } from "@/lib/types";

export type CardTeam = Pick<Team, "id" | "name" | "shortName" | "code" | "colors" | "crest">;
export interface PredictItem {
  matchId: string;
  kickoffAt: string;
  label: string; // "VC Cup · Quarter-final · Sat 13 Dec, 4:00 pm"
  home: CardTeam;
  away: CardTeam;
  count: number;
  mine: { home: number; away: number } | null;
}

/** "2d 4h", "3h 12m", "8m 05s". */
function lockText(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}m ${String(s % 60).padStart(2, "0")}s`;
}

/** Server-clock-aligned "now" that ticks (once a second under an hour to go, else every 30 s). */
function useServerNow(serverNow: number) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const offset = serverNow - Date.now();
    const tick = () => setNow(Date.now() + offset);
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [serverNow]);
  return now;
}

/** The interactive "Predict now" grid for upcoming matches. */
export function PredictCards({ items, serverNow, signedIn: initialSignedIn }: { items: PredictItem[]; serverNow: number; signedIn: boolean }) {
  const now = useServerNow(serverNow);
  const [signedIn, setSignedIn] = useState(initialSignedIn);
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map((it, i) => (
        <li key={it.matchId} className="motion-safe:animate-rise-in" style={{ animationDelay: `${Math.min(i, 6) * 60}ms` }}>
          <PredictCard item={it} now={now} signedIn={signedIn} onSignedIn={() => setSignedIn(true)} />
        </li>
      ))}
    </ul>
  );
}

function PredictCard({ item, now, signedIn, onSignedIn }: { item: PredictItem; now: number; signedIn: boolean; onSignedIn: () => void }) {
  const [home, setHome] = useState(item.mine?.home ?? 0);
  const [away, setAway] = useState(item.mine?.away ?? 0);
  const [saved, setSaved] = useState(item.mine);
  const [count, setCount] = useState(item.count);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [askName, setAskName] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const left = Date.parse(item.kickoffAt) - now;
  const closed = left <= 0;
  const urgent = !closed && left < 3_600_000;
  const changed = !saved || saved.home !== home || saved.away !== away;

  async function submit() {
    if (!signedIn) {
      setAskName(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/fan/games", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: item.matchId, action: "predict", home, away }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setAskName(true);
        return;
      }
      if (!res.ok) {
        setError(data.error ?? "Could not save your prediction. Try again.");
        return;
      }
      setSaved({ home, away });
      if (typeof data?.prediction?.count === "number") setCount(data.prediction.count);
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2600);
    } catch {
      setError("You're offline. Try again when you're connected.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article
      className={`relative overflow-hidden rounded-card border bg-surface shadow-card transition-colors ${saved ? "border-brand-300" : "border-line"}`}
      aria-label={`${item.home.name} versus ${item.away.name}`}
    >
      <div className="h-1" style={{ background: `linear-gradient(90deg, ${item.home.colors.primary}, ${item.away.colors.primary})` }} aria-hidden="true" />
      <div className="flex items-center justify-between gap-2 px-4 pt-3 text-[11px] font-bold tracking-wide text-ink-muted uppercase">
        <span className="truncate">{item.label}</span>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 tabular-nums normal-case ${
            closed ? "bg-subtle text-ink-muted" : urgent ? "bg-live-soft text-live" : "bg-brand-50 text-brand-fg"
          }`}
          role="timer"
          aria-label={closed ? "Predictions closed" : `Predictions lock in ${lockText(left)}`}
        >
          <ClockIcon size={12} />
          {closed ? "Closed" : `Locks in ${lockText(left)}`}
        </span>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-4">
        <Side team={item.home} value={home} onChange={setHome} disabled={busy || closed} />
        <span className="pb-6 font-display text-xl font-extrabold text-ink-faint" aria-hidden="true">
          –
        </span>
        <Side team={item.away} value={away} onChange={setAway} disabled={busy || closed} />
      </div>

      <div className="border-t border-line bg-canvas/60 px-4 py-3">
        {askName && !signedIn ? (
          <NameForm
            label="Pick a name for the leaderboard (a nickname is fine)"
            onSignedIn={() => {
              onSignedIn();
              setAskName(false);
            }}
          />
        ) : (
          <div className="flex items-center gap-3">
            <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-xs text-ink-muted">
              <UsersIcon size={14} />
              {count} {count === 1 ? "prediction" : "predictions"}
            </span>
            {justSaved ? (
              <span role="status" className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-win/15 px-3 text-sm font-extrabold text-win motion-safe:animate-saved">
                <CheckIcon size={16} /> Saved {saved?.home}–{saved?.away}
              </span>
            ) : closed ? (
              <span className="text-sm font-bold text-ink-muted">{saved ? `Your pick: ${saved.home}–${saved.away}` : "Predictions closed"}</span>
            ) : (
              <button
                type="button"
                onClick={submit}
                disabled={busy || (!changed && !!saved)}
                className="h-10 rounded-lg bg-brand-700 px-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-brand-800 active:scale-[0.97] disabled:bg-subtle disabled:text-ink-muted"
              >
                {busy ? "Saving…" : saved ? (changed ? "Update pick" : `✓ ${saved.home}–${saved.away} locked in`) : "Lock in prediction"}
              </button>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm font-semibold text-live">
            {error}
          </p>
        )}
      </div>
    </article>
  );
}

function Side({ team, value, onChange, disabled }: { team: CardTeam; value: number; onChange: (n: number) => void; disabled: boolean }) {
  const btn =
    "grid size-9 place-items-center rounded-full border border-line-strong bg-surface text-lg font-bold text-ink transition hover:border-brand-500 hover:text-brand-fg active:scale-90 disabled:opacity-40";
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 text-center">
      <TeamCrest team={team} size="lg" />
      <span className="line-clamp-2 min-h-[2.5em] text-sm leading-tight font-bold">{team.shortName}</span>
      <div className="flex items-center gap-2">
        <button type="button" className={btn} disabled={disabled || value <= 0} onClick={() => onChange(value - 1)} aria-label={`One goal fewer for ${team.name}`}>
          −
        </button>
        <span key={value} className="w-9 font-display text-4xl leading-none font-extrabold tabular-nums motion-safe:animate-score-pop" aria-live="polite" aria-label={`${team.name} ${value}`}>
          {value}
        </span>
        <button type="button" className={btn} disabled={disabled || value >= 15} onClick={() => onChange(value + 1)} aria-label={`One goal more for ${team.name}`}>
          +
        </button>
      </div>
    </div>
  );
}
