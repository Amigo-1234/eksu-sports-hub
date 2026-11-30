"use client";

import { useState } from "react";
import { assignEventAssist, assignEventPlayer, replacePlaceholder } from "@/lib/admin/actions/matches";
import { isProvisionalName } from "@/lib/lineup";
import { ActionForm, Submit } from "./ActionForm";
import { btn, Field, inputCls, selectCls } from "./ui";

type SquadEntry = { player_id: string; shirt_number: number; name: string | null };
const label = (p: SquadEntry) => `#${p.shirt_number}${p.name ? ` ${p.name}` : ""}${isProvisionalName(p.name) ? " (provisional)" : ""}`;

/** Name / change / clear the player of one event (goal, penalty, injury). */
export function EventPlayerForm({ matchId, eventId, squad, currentPlayerId }: { matchId: string; eventId: string; squad: SquadEntry[]; currentPlayerId: string | null }) {
  return (
    <details className="mt-1 text-sm">
      <summary className="cursor-pointer font-bold text-brand-700">{currentPlayerId ? "Change player" : "Name the player"}</summary>
      <ActionForm action={assignEventPlayer} className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <input type="hidden" name="match_id" value={matchId} />
        <input type="hidden" name="event_id" value={eventId} />
        <Field label="Player">
          <select name="player_id" defaultValue={currentPlayerId ?? ""} className={selectCls}>
            <option value="">Not known</option>
            {squad.map((p) => (
              <option key={p.player_id} value={p.player_id}>{label(p)}</option>
            ))}
          </select>
        </Field>
        <Field label="Reason">
          <input name="reason" required maxLength={300} placeholder="e.g. Confirmed with the referee" className={inputCls} />
        </Field>
        <Submit className={btn.primary}>Save</Submit>
      </ActionForm>
    </details>
  );
}

/** Swap a provisional player for a real, registered squad member in this match only. */
export function ReplacePlaceholderForm({ matchId, teams }: { matchId: string; teams: { id: string; name: string; squad: SquadEntry[] }[] }) {
  const withProvisional = teams.filter((t) => t.squad.some((p) => isProvisionalName(p.name)));
  const [teamId, setTeamId] = useState(withProvisional[0]?.id ?? "");
  if (withProvisional.length === 0) return <p className="text-sm text-ink-muted">No provisional players in these squads.</p>;
  const squad = withProvisional.find((t) => t.id === teamId)?.squad ?? [];
  return (
    <ActionForm action={replacePlaceholder} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="match_id" value={matchId} />
      <Field label="Team">
        <select value={teamId} onChange={(e) => setTeamId(e.target.value)} className={selectCls}>
          {withProvisional.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      </Field>
      <Field label="Provisional player">
        <select name="placeholder_id" required className={selectCls}>
          {squad.filter((p) => isProvisionalName(p.name)).map((p) => (
            <option key={p.player_id} value={p.player_id}>{label(p)}</option>
          ))}
        </select>
      </Field>
      <Field label="Real player (must be in the squad)">
        <select name="player_id" required className={selectCls}>
          {squad.filter((p) => !isProvisionalName(p.name)).map((p) => (
            <option key={p.player_id} value={p.player_id}>{label(p)}</option>
          ))}
        </select>
      </Field>
      <Field label="Reason (optional)">
        <input name="reason" maxLength={300} placeholder="e.g. Team sheet received after the match" className={inputCls} />
      </Field>
      <div className="sm:col-span-2">
        <Submit className={btn.primary}>Replace in this match</Submit>
      </div>
    </ActionForm>
  );
}

/** Name / change / clear the assist on a goal. */
export function EventAssistForm({ matchId, eventId, squad, currentPlayerId }: { matchId: string; eventId: string; squad: SquadEntry[]; currentPlayerId: string | null }) {
  return (
    <details className="mt-1 text-sm">
      <summary className="cursor-pointer font-bold text-brand-700">{currentPlayerId ? "Change assist" : "Add assist"}</summary>
      <ActionForm action={assignEventAssist} className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <input type="hidden" name="match_id" value={matchId} />
        <input type="hidden" name="event_id" value={eventId} />
        <Field label="Assisted by">
          <select name="player_id" defaultValue={currentPlayerId ?? ""} className={selectCls}>
            <option value="">No assist / not known</option>
            {squad.map((p) => (
              <option key={p.player_id} value={p.player_id}>{label(p)}</option>
            ))}
          </select>
        </Field>
        <Field label="Reason">
          <input name="reason" required maxLength={300} placeholder="e.g. Confirmed from the match video" className={inputCls} />
        </Field>
        <Submit className={btn.primary}>Save</Submit>
      </ActionForm>
    </details>
  );
}
