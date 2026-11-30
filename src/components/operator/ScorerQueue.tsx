"use client";

import { useState } from "react";
import { operatorActions } from "@/lib/operator/actions";
import { creditedSide, playerStatuses, SCORING_TYPES } from "@/lib/operator/engine";
import type { AssignmentSeed, OpEvent, OpMatchState } from "@/lib/operator/types";
import { EVENT_LABEL } from "./labels";
import { ConfirmButton, ErrorNote, ShirtGrid } from "./pickers";
import { Sheet } from "./Sheet";
import { useSubmit } from "./flows/useSubmit";

const minute = (e: OpEvent) => (e.addedTime ? `${e.minute}+${e.addedTime}'` : `${e.minute}'`);

/**
 * Goals with their scorers: anything recorded without one is flagged
 * "Scorer not yet confirmed" with a big button to name them; named scorers
 * can be changed. The goal itself is never re-recorded (no second goal,
 * no second alert): only its player changes, everywhere.
 */
export function ScorerQueue({ seed, state, onNamed }: { seed: AssignmentSeed; state: OpMatchState; onNamed: (msg: string) => void }) {
  const [open, setOpen] = useState<OpEvent | null>(null);
  const goals = state.events.filter((e) => !e.voided && SCORING_TYPES.includes(e.type));
  if (goals.length === 0) return null;
  const pending = goals.filter((e) => e.shirt === null).length;
  const teamOf = (e: OpEvent) => (creditedSide(e) === "home" ? seed.match.homeTeam : seed.match.awayTeam);

  return (
    <section aria-labelledby="scorers-h" className="mt-5">
      <h2 id="scorers-h" className="mb-2 flex items-center gap-2 font-display text-xl font-extrabold tracking-tight uppercase">
        Goals
        {pending > 0 && <span className="rounded-full bg-live px-2 py-0.5 font-sans text-xs font-black text-white">{pending} to name</span>}
      </h2>
      <ul className="space-y-2">
        {[...goals].reverse().map((e) => (
          <li key={e.id} className={`flex items-center gap-3 rounded-xl border-2 p-2.5 ${e.shirt === null ? "border-live bg-live-soft" : "border-line bg-surface"}`}>
            <span className="w-12 shrink-0 text-center font-display text-xl font-extrabold tabular-nums">{minute(e)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-extrabold uppercase">{EVENT_LABEL[e.type]} · {teamOf(e).shortName}</span>
              <span className={`block text-sm leading-tight ${e.shirt === null ? "font-bold text-live" : "truncate text-ink-muted"}`}>
                {e.shirt === null
                  ? "Scorer not yet confirmed"
                  : `No. ${e.shirt}${e.type === "OWN_GOAL" ? " (own goal)" : ""}${e.assist != null ? ` · assist No. ${e.assist}` : ""}`}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setOpen(e)}
              className={`h-12 shrink-0 rounded-xl px-4 text-sm font-extrabold uppercase ${e.shirt === null ? "bg-ink text-white" : "border-2 border-line-strong"}`}
            >
              {e.shirt === null ? "Name scorer" : "Change"}
            </button>
          </li>
        ))}
      </ul>
      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open ? `${EVENT_LABEL[open.type]} ${minute(open)} · scorer` : ""}>
        {open && <AssignScorer key={open.id} state={state} event={open} onDone={(shirt) => { setOpen(null); onNamed(shirt === null ? "Scorer cleared" : `Scorer named: No. ${shirt}`); }} />}
      </Sheet>
    </section>
  );
}

function AssignScorer({ state, event, onDone }: { state: OpMatchState; event: OpEvent; onDone: (shirt: number | null) => void }) {
  const [shirt, setShirt] = useState<number | null>(event.shirt);
  const [assist, setAssist] = useState<number | null>(event.assist ?? null);
  const { submit, error } = useSubmit(() => onDone(shirt));
  const canAssist = event.type === "GOAL";
  const changed = shirt !== event.shirt || (canAssist && assist !== (event.assist ?? null));
  const save = () =>
    submit(() => {
      // Scorer first (so a swapped scorer/assist pair never clashes), then the assist.
      const clearAssist = canAssist && assist !== (event.assist ?? null) && event.assist === shirt;
      if (clearAssist) {
        const r0 = operatorActions.assignAssist(state.matchId, event.id, null);
        if (!r0.ok) return r0;
      }
      if (shirt !== event.shirt) {
        const r = operatorActions.assignPlayer(state.matchId, event.id, shirt);
        if (!r.ok) return r;
      }
      if (canAssist && assist !== (clearAssist ? null : (event.assist ?? null))) return operatorActions.assignAssist(state.matchId, event.id, assist);
      return { ok: true };
    });
  return (
    <div>
      <ErrorNote message={error} />
      <ShirtGrid
        side={event.side}
        legend={event.type === "OWN_GOAL" ? "Who put it into their own net?" : "Who scored?"}
        value={shirt}
        onChange={(n) => {
          setShirt(n);
          if (n !== null && n === assist) setAssist(null);
        }}
        statuses={playerStatuses(state, event.side)}
        allowUnknown
        scope="all"
      />
      {canAssist && (
        <div className="mt-5">
          <ShirtGrid
            side={event.side}
            legend="Assisted by (optional)"
            value={assist}
            onChange={setAssist}
            statuses={playerStatuses(state, event.side)}
            unavailable={(n) => (n === shirt ? "Scorer" : null)}
            allowUnknown
            scope="all"
          />
        </div>
      )}
      <div className="sticky -bottom-4 -mx-4 mt-4 -mb-4 border-t border-line bg-surface px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <ConfirmButton tone="go" disabled={!changed} label={shirt === null ? "Mark scorer unknown" : `Confirm No. ${shirt}${canAssist && assist !== null ? ` · assist No. ${assist}` : ""}`} onClick={save} />
      </div>
    </div>
  );
}
