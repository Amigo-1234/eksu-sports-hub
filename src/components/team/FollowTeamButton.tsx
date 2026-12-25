"use client";

import { useEffect, useState } from "react";
import { NameForm } from "@/components/fan/NameForm";
import { toggleMyTeam, useIsStarred } from "@/components/myteams/my-teams";
import { CheckIcon } from "@/components/ui/icons";

type State = { signed_in: boolean; following: boolean; count: number | null };

const fmt = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k` : String(n));

/**
 * Follow a team (light sign-in: a name on this browser). Shows the follower
 * count. Following adds the team to "My teams" here; it never turns on push
 * alerts (that is the separate Alerts button).
 */
export function FollowTeamButton({ teamId, teamName, initialCount }: { teamId: string; teamName: string; initialCount: number | null }) {
  const [state, setState] = useState<State>({ signed_in: false, following: false, count: initialCount });
  const [busy, setBusy] = useState(false);
  const [askName, setAskName] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const starred = useIsStarred(teamId);
  // The page decides whether a count belongs here; one arriving later would push the buttons onto a new row.
  const showCount = initialCount !== null;

  useEffect(() => {
    let live = true;
    fetch(`/api/follow?team=${teamId}`)
      .then((r) => r.json())
      .then((d: State) => live && setState((s) => ({ ...d, count: d.count ?? s.count })))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [teamId]);

  async function send(follow: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/follow", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ team: teamId, follow }) });
      const d = await res.json().catch(() => ({}));
      if (res.status === 403 && d.signin) {
        setAskName(true);
        return;
      }
      if (!res.ok) {
        setError(d.error ?? "Could not update. Try again.");
        return;
      }
      setState(d);
      if (follow && !starred) toggleMyTeam(teamId);
    } catch {
      setError("You're offline. Try again when connected.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={busy}
          aria-pressed={state.following}
          onClick={() => (state.signed_in || !state.following ? send(!state.following) : setAskName(true))}
          className={`inline-flex h-10 min-w-28 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-bold whitespace-nowrap disabled:opacity-60 ${
            state.following ? "border border-line-strong bg-surface text-ink hover:bg-subtle" : "border border-ink bg-ink text-surface hover:bg-ink/90"
          }`}
        >
          {state.following ? <CheckIcon size={16} /> : <span aria-hidden="true" className="text-base leading-none">+</span>}
          {state.following ? "Following" : "Follow"}
        </button>
        {showCount && state.count !== null && (
          <span className="text-sm text-ink-muted">
            <strong className="text-ink tabular-nums">{fmt(state.count)}</strong> {state.count === 1 ? "follower" : "followers"}
          </span>
        )}
      </div>
      {error && <p role="alert" className="text-xs font-bold text-live">{error}</p>}
      {askName && (
        <div className="mt-2 w-full max-w-sm rounded-xl border border-line bg-surface p-3 shadow-card">
          <NameForm
            label={`Follow ${teamName}. What should we call you?`}
            onSignedIn={() => {
              setAskName(false);
              void send(true);
            }}
          />
        </div>
      )}
    </div>
  );
}
