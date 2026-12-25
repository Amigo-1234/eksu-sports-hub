"use client";

import { useState } from "react";
import Link from "next/link";
import { Sheet } from "@/components/operator/Sheet";
import { TeamCrest } from "@/components/team/TeamCrest";
import { BallIcon, CardIcon } from "@/components/ui/icons";
import { currentPitch, isProvisionalName, startingPitch, type PitchPlayer } from "@/lib/lineup";
import { teamPath } from "@/lib/seo";
import type { MatchDetail, MatchEvent, PublicLineup, PublicLineupPlayer, Team } from "@/lib/types";

/*
 * Both teams on one pitch (home attacks up from the bottom, away attacks down
 * from the top), a Starting XI / on-the-pitch-now switch, both benches, and a
 * tap-for-details sheet per player. Everything comes from the confirmed team
 * sheets and recorded events: no ratings, photos or invented players.
 */

type Side = "home" | "away";
type View = "start" | "now";

const minuteLabel = (m: number, extra?: number | null) => (extra ? `${m}+${extra}'` : `${m}'`);

/** Map a team's half-pitch coordinates (0–100, attacking up) onto the full pitch. */
function place(p: PitchPlayer, side: Side) {
  return side === "home"
    ? { left: p.x, top: 50 + p.y / 2 }
    : { left: 100 - p.x, top: 50 - p.y / 2 };
}

function PlayerDot({ p, team, onOpen }: { p: PitchPlayer; team: Team; onOpen: () => void }) {
  const gk = p.goalkeeper;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col items-center rounded-md focus-visible:outline-2 focus-visible:outline-white"
      aria-label={[p.name ?? `Number ${p.shirt}`, `number ${p.shirt}`, team.shortName, p.captain && "captain", gk && "goalkeeper", p.goals ? `${p.goals} goal${p.goals > 1 ? "s" : ""}` : null, p.booked && "booked", p.cameOn && `came on ${minuteLabel(p.cameOn.minute, p.cameOn.extra)}`]
        .filter(Boolean)
        .join(", ")}
    >
      <span aria-hidden="true" className="relative">
        <span
          className="grid size-7 place-items-center rounded-full border-2 font-display text-[13px] font-extrabold tabular-nums shadow-sm min-[400px]:size-8 min-[400px]:text-sm"
          style={gk ? { background: "var(--color-accent-400)", color: "#111", borderColor: "#111" } : { background: team.colors.primary, color: team.colors.secondary, borderColor: team.colors.secondary }}
        >
          {p.shirt}
        </span>
        {p.captain && <span className="absolute -top-1 -left-1.5 grid size-3.5 place-items-center rounded-full bg-ink text-[8px] font-black text-surface">C</span>}
        {p.booked && <span className="absolute -top-1 -right-1 h-2.5 w-[7px] rounded-[2px] bg-accent-400 ring-1 ring-black/40" />}
        {!!p.goals && (
          <span className="absolute -right-2 -bottom-1 flex items-center rounded-full bg-white px-px text-[8px] leading-3.5 font-black text-black">
            <BallIcon size={10} />
            {p.goals > 1 ? p.goals : ""}
          </span>
        )}
        {p.cameOn && <span className="absolute -bottom-1 -left-1.5 grid size-3.5 place-items-center rounded-full bg-win text-[9px] font-black text-white">↑</span>}
      </span>
      <span aria-hidden="true" className="mt-0.5 max-w-full truncate rounded bg-black/55 px-1 text-[9.5px] leading-[15px] font-semibold text-white min-[400px]:text-[10.5px]">
        {p.jerseyName ? p.jerseyName.toUpperCase() : shortName(p.name, p.shirt)}
      </span>
    </button>
  );
}

/** "Abdulsalam Kolawole" → "A. Kolawole" so labels fit on small phones; single names stay whole. */
function shortName(name: string | null, shirt: number) {
  if (!name) return `No. ${shirt}`;
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2 || name.length <= 12) return name;
  return `${parts[0][0]}. ${parts.slice(1).join(" ")}`;
}

function TeamBar({ team, formation, confirmed, predicted = false }: { team: Team; formation: string | null; confirmed: boolean; predicted?: boolean }) {
  return (
    <div className="flex items-center gap-2 px-1 py-2">
      <Link href={teamPath(team)} className="flex min-w-0 flex-1 items-center gap-2 hover:text-brand-fg">
        <TeamCrest team={team} size="sm" />
        <span className="truncate font-display text-[17px] font-extrabold uppercase">{team.name}</span>
      </Link>
      {predicted && <span className="shrink-0 rounded-md bg-warn-soft px-2 py-0.5 text-xs font-extrabold text-warn uppercase">Predicted</span>}
      {confirmed ? (
        formation && <span className="shrink-0 rounded-md bg-subtle px-2 py-0.5 text-sm font-extrabold tabular-nums">{formation}</span>
      ) : (
        <span className="shrink-0 rounded-md bg-subtle px-2 py-0.5 text-xs font-bold text-ink-muted">Lineup not confirmed</span>
      )}
    </div>
  );
}

function Pitch({ home, away, onOpen }: { home: { team: Team; players: PitchPlayer[] | null }; away: { team: Team; players: PitchPlayer[] | null }; onOpen: (side: Side, shirt: number) => void }) {
  const half = (side: Side, data: { team: Team; players: PitchPlayer[] | null }) =>
    data.players === null ? (
      <li className={`absolute inset-x-0 grid h-1/2 place-items-center ${side === "home" ? "top-1/2" : "top-0"}`}>
        <span className="rounded-full bg-black/45 px-3 py-1 text-xs font-bold text-white">{data.team.shortName}: lineup not confirmed</span>
      </li>
    ) : (
      data.players.map((p) => {
        const pos = place(p, side);
        return (
          <li
            key={`${side}-${p.shirt}`}
            className="absolute flex w-[21%] -translate-x-1/2 -translate-y-1/2 justify-center"
            style={{ left: `${Math.min(91, Math.max(9, pos.left))}%`, top: `${Math.min(96.5, Math.max(3.5, pos.top))}%` }}
          >
            <PlayerDot p={p} team={data.team} onOpen={() => onOpen(side, p.shirt)} />
          </li>
        );
      })
    );
  return (
    <div className="relative mx-auto aspect-[68/112] w-full max-w-[28rem] overflow-hidden rounded-card bg-pitch">
      <svg viewBox="0 0 68 112" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true" focusable="false">
        {Array.from({ length: 14 }, (_, i) => (
          <rect key={i} x="0" y={i * 8} width="68" height="4" className="fill-pitch-stripe" />
        ))}
        <g fill="none" className="stroke-pitch-line" strokeWidth="0.35" vectorEffect="non-scaling-stroke">
          <rect x="2" y="2" width="64" height="108" />
          <line x1="2" y1="56" x2="66" y2="56" />
          <circle cx="34" cy="56" r="7" />
          <rect x="16" y="2" width="36" height="14" />
          <rect x="25" y="2" width="18" height="5" />
          <rect x="16" y="96" width="36" height="14" />
          <rect x="25" y="105" width="18" height="5" />
        </g>
      </svg>
      <ol aria-label={`${away.team.name} (top) and ${home.team.name} (bottom) on the pitch`} className="absolute inset-0 m-0 list-none p-0">
        {half("away", away)}
        {half("home", home)}
      </ol>
    </div>
  );
}

function BenchList({ team, lineup, onOpen, side }: { team: Team; lineup: PublicLineup | undefined; onOpen: (side: Side, shirt: number) => void; side: Side }) {
  const subs = lineup?.players.filter((p) => p.role === "SUBSTITUTE") ?? [];
  return (
    <div className="min-w-0">
      <p className="mb-1 flex items-center gap-1.5 truncate px-1 text-xs font-bold text-ink-muted uppercase">
        <TeamCrest team={team} size="xs" />
        <span className="truncate">{team.shortName}</span>
      </p>
      {!lineup ? (
        <p className="px-1 text-sm text-ink-faint">Not confirmed.</p>
      ) : subs.length === 0 ? (
        <p className="px-1 text-sm text-ink-faint">None named.</p>
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
          {subs.map((p) => (
            <li key={p.shirtNumber}>
              <button type="button" onClick={() => onOpen(side, p.shirtNumber)} className="flex min-h-10 w-full items-center gap-2 px-2 py-1.5 text-left text-sm hover:bg-subtle">
                <span className="w-5 shrink-0 text-right font-display font-bold text-ink-muted tabular-nums">{p.shirtNumber}</span>
                <span className="min-w-0 flex-1 truncate">{p.name ?? `No. ${p.shirtNumber}`}</span>
                <Marks p={p} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Marks({ p }: { p: PublicLineupPlayer }) {
  return (
    <span className="flex shrink-0 items-center gap-1 text-[11px] font-bold">
      {p.subbedOn && <span className="text-win">↑{p.onMinute !== null ? minuteLabel(p.onMinute, p.onExtra) : ""}</span>}
      {p.subbedOff && <span className="text-loss">↓{p.offMinute !== null ? minuteLabel(p.offMinute, p.offExtra) : ""}</span>}
      {p.goals > 0 && (
        <span className="inline-flex items-center">
          <BallIcon size={12} />
          {p.goals > 1 ? `×${p.goals}` : ""}
        </span>
      )}
      {p.booked && !p.sentOff && <CardIcon size={12} color="yellow" />}
      {p.sentOff && <CardIcon size={12} color="red" />}
    </span>
  );
}

const EVENT_TEXT: Partial<Record<MatchEvent["type"], string>> = {
  GOAL: "Goal",
  PENALTY_GOAL: "Penalty goal",
  OWN_GOAL: "Own goal",
  PENALTY_MISS: "Missed penalty",
  PENALTY_SAVED: "Penalty saved",
  YELLOW_CARD: "Yellow card",
  SECOND_YELLOW: "Second yellow (sent off)",
  RED_CARD: "Red card",
  SUSPENSION_RETURN: "Returned from suspension",
  EXCLUSION: "Excluded",
};

function PlayerSheet({ open, onClose, team, player, events }: { open: boolean; onClose: () => void; team: Team | null; player: PublicLineupPlayer | null; events: MatchEvent[] }) {
  if (!team || !player) return <Sheet open={false} onClose={onClose} title="" closeLabel="Close">{null}</Sheet>;
  const mine = events.filter((e) => e.teamId === team.id && (e.player.shirtNumber === player.shirtNumber || (e.type === "SUBSTITUTION" && e.playerIn?.shirtNumber === player.shirtNumber)));
  const lines = mine.map((e) => {
    if (e.type === "SUBSTITUTION") return e.playerIn?.shirtNumber === player.shirtNumber ? `Came on ${minuteLabel(e.minute, e.addedTime)}` : `Went off ${minuteLabel(e.minute, e.addedTime)}`;
    return `${EVENT_TEXT[e.type] ?? e.type.replace(/_/g, " ").toLowerCase()} ${minuteLabel(e.minute, e.addedTime)}`;
  });
  const role = player.goalkeeper ? "Goalkeeper" : player.position;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      closeLabel="Close"
      title={
        <span className="flex items-center gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-full border-2 font-display text-sm font-extrabold" style={{ background: team.colors.primary, color: team.colors.secondary, borderColor: team.colors.secondary }}>
            {player.shirtNumber}
          </span>
          <span className="min-w-0 truncate">{player.name ?? `No. ${player.shirtNumber}`}</span>
        </span>
      }
    >
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-lg bg-subtle p-2">
          <dt className="text-[11px] font-bold text-ink-faint uppercase">Team</dt>
          <dd className="font-semibold">
            <Link href={teamPath(team)} className="hover:text-brand-fg">{team.name}</Link>
          </dd>
        </div>
        <div className="rounded-lg bg-subtle p-2">
          <dt className="text-[11px] font-bold text-ink-faint uppercase">Role</dt>
          <dd className="font-semibold">
            {player.role === "STARTER" ? "Starter" : "Substitute"}
            {role ? ` · ${role}` : ""}
            {player.captain ? " · Captain" : ""}
          </dd>
        </div>
      </dl>
      {isProvisionalName(player.name) && (
        <p className="mt-3 rounded-lg border border-dashed border-line-strong px-3 py-2 text-sm text-ink-muted">
          Provisional player: the team had not registered its players, so the real name is not confirmed yet.
        </p>
      )}
      <h3 className="mt-4 mb-1.5 text-xs font-bold tracking-wide text-ink-muted uppercase">In this match</h3>
      {lines.length === 0 ? (
        <p className="text-sm text-ink-muted">No goals, cards or substitutions recorded.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {lines.map((l, i) => (
            <li key={i} className="rounded-lg border border-line px-3 py-2 font-medium first-letter:uppercase">{l}</li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

/** Both line-ups on one pitch. Renders nothing special when neither is published (the caller shows an empty state). */
export function MatchLineups({ match }: { match: MatchDetail }) {
  const lineups = match.lineups ?? [];
  const home = lineups.find((l) => l.teamId === match.homeTeamId);
  const away = lineups.find((l) => l.teamId === match.awayTeamId);
  const started = match.score !== null;
  const [view, setView] = useState<View>(started ? "now" : "start");
  const [open, setOpen] = useState<{ side: Side; shirt: number } | null>(null);

  const events = [...match.events].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
  const temporaryReds = !!match.clock?.rules?.redCardSuspensionSeconds;
  const players = (l: PublicLineup | undefined, team: Team) =>
    !l ? null : view === "now" && started ? currentPitch(l, team.id, events, temporaryReds) : startingPitch(l);

  const nowLabel = match.status === "FULL_TIME" ? "At full-time" : "On the pitch";
  const selected = open ? (open.side === "home" ? home : away)?.players.find((p) => p.shirtNumber === open.shirt) ?? null : null;
  const selectedTeam = open ? (open.side === "home" ? match.homeTeam : match.awayTeam) : null;

  return (
    <div className="space-y-3">
      {started && (
        <div role="radiogroup" aria-label="Line-up view" className="mx-auto grid max-w-[28rem] grid-cols-2 rounded-xl bg-subtle p-1 text-sm font-bold">
          {(
            [
              ["start", "Starting XI"],
              ["now", nowLabel],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={view === v}
              onClick={() => setView(v)}
              className={`h-9 rounded-lg ${view === v ? "bg-surface text-ink shadow-sm" : "text-ink-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="mx-auto max-w-[28rem]">
        <TeamBar team={match.awayTeam} formation={away?.formation ?? null} confirmed={!!away} predicted={!!away?.predicted} />
        <Pitch
          home={{ team: match.homeTeam, players: players(home, match.homeTeam) }}
          away={{ team: match.awayTeam, players: players(away, match.awayTeam) }}
          onOpen={(side, shirt) => setOpen({ side, shirt })}
        />
        <TeamBar team={match.homeTeam} formation={home?.formation ?? null} confirmed={!!home} predicted={!!home?.predicted} />
      </div>
      <section aria-labelledby="bench-h" className="mx-auto max-w-[28rem]">
        <h3 id="bench-h" className="mb-2 text-xs font-bold tracking-wide text-ink-muted uppercase">Substitutes</h3>
        <div className="grid grid-cols-2 gap-2">
          <BenchList team={match.homeTeam} lineup={home} side="home" onOpen={(s, n) => setOpen({ side: s, shirt: n })} />
          <BenchList team={match.awayTeam} lineup={away} side="away" onOpen={(s, n) => setOpen({ side: s, shirt: n })} />
        </div>
      </section>
      <PlayerSheet open={!!open && !!selected} onClose={() => setOpen(null)} team={selectedTeam} player={selected} events={events} />
    </div>
  );
}
