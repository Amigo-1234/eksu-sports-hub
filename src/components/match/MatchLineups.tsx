"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { KitShirt } from "@/components/lineup/KitShirt";
import { Sheet } from "@/components/operator/Sheet";
import { TeamCrest } from "@/components/team/TeamCrest";
import { BallIcon, CardIcon } from "@/components/ui/icons";
import { keeperKit, teamKit } from "@/lib/colors";
import { currentPitch, isProvisionalName, startingPitch, type PitchPlayer } from "@/lib/lineup";
import { teamPath } from "@/lib/seo";
import type { MatchDetail, MatchEvent, PublicLineup, PublicLineupPlayer, Team } from "@/lib/types";

/*
 * Both teams on one pitch (home attacks up from the bottom, away attacks down
 * from the top), each player as a shirt in the team's colours, a Starting XI /
 * on-the-pitch-now switch, substitutions per team, and a tap-for-details sheet. Everything comes from the confirmed team
 * sheets and recorded events: no ratings, photos or invented players.
 */

type Side = "home" | "away";
type View = "start" | "now";

const minuteLabel = (m: number, extra?: number | null) => (extra ? `${m}+${extra}'` : `${m}'`);

/** Map a team's half-pitch coordinates (0–100, attacking up) onto the full pitch. */
function place(p: PitchPlayer, side: Side) {
  // Outfield players stand a little further up, so the goalkeeper's shirt has its own space.
  const y = p.goalkeeper ? Math.max(p.y, 90) : Math.max(9, p.y - 6);
  return side === "home"
    ? { left: p.x, top: 50 + y / 2 }
    : { left: 100 - p.x, top: 50 - y / 2 };
}

/** Small round mark on the corner of a shirt. */
function Badge({ at, className = "", children }: { at: string; className?: string; children: ReactNode }) {
  return <span className={`absolute grid size-[17px] place-items-center rounded-full bg-white text-black shadow-[0_1px_2px_rgb(0_0_0/0.45)] ${at} ${className}`}>{children}</span>;
}

/** `sheet`: the player's match record. `start`: the Starting XI view, where later exits are marked too. */
function PitchShirt({ p, sheet, start, team, onOpen }: { p: PitchPlayer; sheet: PublicLineupPlayer | undefined; start: boolean; team: Team; onOpen: () => void }) {
  const off = start && !!sheet?.subbedOff;
  const sentOff = start && !!sheet?.sentOff;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full flex-col items-center rounded-lg focus-visible:outline-2 focus-visible:outline-white"
      aria-label={[
        p.name ?? `Number ${p.shirt}`,
        `number ${p.shirt}`,
        team.shortName,
        p.captain && "captain",
        p.goalkeeper && "goalkeeper",
        p.goals ? `${p.goals} goal${p.goals > 1 ? "s" : ""}` : null,
        sentOff ? "sent off" : p.booked && "booked",
        p.cameOn && `came on ${minuteLabel(p.cameOn.minute, p.cameOn.extra)}`,
        off && (sheet?.offMinute != null ? `went off ${minuteLabel(sheet.offMinute, sheet.offExtra)}` : "went off"),
      ]
        .filter(Boolean)
        .join(", ")}
    >
      <span aria-hidden="true" className="relative transition-transform group-active:scale-95">
        <KitShirt kit={p.goalkeeper ? keeperKit(team.colors) : teamKit(team.colors)} number={p.shirt} size={44} className="drop-shadow-[0_2px_3px_rgb(0_0_0/0.4)]" />
        {(p.booked || sentOff) && (
          <Badge at="-top-1 -right-1.5">
            <CardIcon size={11} color={sentOff ? "red" : "yellow"} />
          </Badge>
        )}
        {!!p.goals && (
          <Badge at="-right-1.5 -bottom-0.5" className={p.goals > 1 ? "w-auto! grid-flow-col px-1 text-[10px] leading-none font-black" : ""}>
            <BallIcon size={12} />
            {p.goals > 1 ? p.goals : null}
          </Badge>
        )}
        {p.cameOn && (
          <Badge at="-bottom-0.5 -left-1.5" className="bg-[#15803d]! text-[11px] leading-none font-black text-white!">
            ↑
          </Badge>
        )}
        {off && (
          <Badge at="-bottom-0.5 -left-1.5" className="bg-[#c0262d]! text-[11px] leading-none font-black text-white!">
            ↓
          </Badge>
        )}
      </span>
      <span aria-hidden="true" className="mt-0.5 line-clamp-1 max-w-full text-center text-[11px] leading-[14px] font-semibold break-all text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.75)] min-[400px]:text-xs min-[400px]:leading-4">
        {p.jerseyName ? p.jerseyName.toUpperCase() : shortName(p.name, p.shirt)}
        {p.captain && " (c)"}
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
    <div className="flex min-h-14 items-center gap-2.5 px-3 py-2">
      <Link href={teamPath(team)} className="flex min-w-0 flex-1 items-center gap-2.5 hover:text-brand-fg">
        <TeamCrest team={team} size="md" />
        <span className="min-w-0">
          <span className="block truncate text-[15px] leading-tight font-bold">{team.name}</span>
          {confirmed && formation && <span className="block text-[13px] leading-tight font-medium text-ink-muted tabular-nums">{formation}</span>}
          {!confirmed && <span className="block text-[13px] leading-tight text-ink-muted">Line-up not confirmed</span>}
        </span>
      </Link>
      {predicted && <span className="shrink-0 rounded-md bg-warn-soft px-2 py-0.5 text-xs font-extrabold text-warn uppercase">Predicted</span>}
      <KitShirt kit={teamKit(team.colors)} size={26} />
    </div>
  );
}

interface PitchSide {
  team: Team;
  players: PitchPlayer[] | null;
  lineup: PublicLineup | undefined;
}

function Pitch({ home, away, start, onOpen }: { home: PitchSide; away: PitchSide; start: boolean; onOpen: (side: Side, shirt: number) => void }) {
  const half = (side: Side, data: PitchSide) =>
    data.players === null ? (
      <li className={`absolute inset-x-0 grid h-1/2 place-items-center ${side === "home" ? "top-1/2" : "top-0"}`}>
        <span className="rounded-full bg-black/45 px-3 py-1 text-xs font-bold text-white">{data.team.shortName}: line-up not confirmed</span>
      </li>
    ) : (
      data.players.map((p) => {
        const pos = place(p, side);
        return (
          <li
            key={`${side}-${p.shirt}`}
            className="absolute flex w-[21%] -translate-x-1/2 -translate-y-1/2 justify-center"
            style={{ left: `${Math.min(89, Math.max(11, pos.left))}%`, top: `${Math.min(95, Math.max(5, pos.top))}%` }}
          >
            <PitchShirt p={p} sheet={data.lineup?.players.find((x) => x.shirtNumber === p.shirt)} start={start} team={data.team} onOpen={() => onOpen(side, p.shirt)} />
          </li>
        );
      })
    );
  return (
    <div className="relative aspect-[68/142] w-full overflow-hidden bg-pitch">
      <svg viewBox="0 0 68 142" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true" focusable="false">
        {Array.from({ length: 7 }, (_, i) => (
          <rect key={i} x="0" y={i * 20.3} width="68" height="10.15" className="fill-pitch-stripe" />
        ))}
        <g fill="none" className="stroke-pitch-line" strokeWidth="0.35">
          <rect x="2" y="2" width="64" height="138" rx="0.6" />
          <line x1="2" y1="71" x2="66" y2="71" />
          <circle cx="34" cy="71" r="9" />
          <rect x="15" y="2" width="38" height="17" />
          <rect x="25" y="2" width="18" height="6" />
          <path d="M27 19a8 6 0 0 0 14 0M27 123a8 6 0 0 1 14 0" />
          <rect x="15" y="123" width="38" height="17" />
          <rect x="25" y="134" width="18" height="6" />
        </g>
      </svg>
      <ol aria-label={`${away.team.name} (top) and ${home.team.name} (bottom) on the pitch`} className="absolute inset-0 m-0 list-none p-0">
        {half("away", away)}
        {half("home", home)}
      </ol>
    </div>
  );
}

const NUM = "w-6 shrink-0 text-right font-display text-[15px] font-bold text-ink-muted tabular-nums";

/** One team at a time, picked with the crests: who came on (and for whom), then the unused bench. */
function Substitutions({ home, away, events, started, onOpen }: { home: PitchSide; away: PitchSide; events: MatchEvent[]; started: boolean; onOpen: (side: Side, shirt: number) => void }) {
  const [side, setSide] = useState<Side>("home");
  const { team, lineup } = side === "home" ? home : away;
  const subs = lineup?.players.filter((p) => p.role === "SUBSTITUTE") ?? [];
  const used = subs.filter((p) => p.subbedOn).sort((a, b) => (a.onMinute ?? 999) - (b.onMinute ?? 999) || (a.onExtra ?? 0) - (b.onExtra ?? 0));
  const unused = subs.filter((p) => !p.subbedOn);
  const wentOff = (shirt: number) => {
    const e = [...events].reverse().find((x) => x.type === "SUBSTITUTION" && x.teamId === team.id && x.playerIn?.shirtNumber === shirt);
    if (!e || e.player.shirtNumber == null) return null;
    return e.player.name ?? lineup?.players.find((x) => x.shirtNumber === e.player.shirtNumber)?.name ?? `No. ${e.player.shirtNumber}`;
  };

  const row = (p: PublicLineupPlayer) => {
    const out = p.subbedOn ? wentOff(p.shirtNumber) : null;
    return (
      <li key={p.shirtNumber}>
        <button type="button" onClick={() => onOpen(side, p.shirtNumber)} className="flex min-h-13 w-full items-center gap-3 px-3 py-2 text-left hover:bg-subtle">
          <span className={NUM}>{p.shirtNumber}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold">{p.name ?? `No. ${p.shirtNumber}`}</span>
            {out && <span className="block truncate text-[13px] text-ink-muted">Out: {out}</span>}
          </span>
          <Marks p={p} />
        </button>
      </li>
    );
  };

  return (
    <section aria-labelledby="bench-h" className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <div className="flex items-center justify-between gap-3 px-3 py-2.5">
        <h3 id="bench-h" className="text-[15px] font-bold">{started ? "Substitutions" : "Substitutes"}</h3>
        <div role="radiogroup" aria-label="Team" className="flex rounded-full bg-subtle p-1">
          {([["home", home], ["away", away]] as const).map(([s, d]) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={side === s}
              aria-label={d.team.name}
              onClick={() => setSide(s)}
              className={`grid h-9 w-14 place-items-center rounded-full transition-colors ${side === s ? "bg-surface shadow-sm ring-1 ring-line-strong" : "opacity-60 hover:opacity-100"}`}
            >
              <TeamCrest team={d.team} size="sm" />
            </button>
          ))}
        </div>
      </div>
      <p className="border-y border-line bg-subtle/60 px-3 py-1.5 text-xs font-bold text-ink-muted">{team.name}</p>
      {!lineup ? (
        <p className="px-3 py-4 text-sm text-ink-muted">Line-up not confirmed.</p>
      ) : subs.length === 0 ? (
        <p className="px-3 py-4 text-sm text-ink-muted">No substitutes named.</p>
      ) : (
        <>
          {used.length > 0 && <ul className="divide-y divide-line">{used.map(row)}</ul>}
          {started && unused.length > 0 && (
            <h4 className={`bg-subtle/60 px-3 py-1.5 text-xs font-bold text-ink-muted ${used.length > 0 ? "border-y border-line" : "border-b border-line"}`}>On the bench</h4>
          )}
          {unused.length > 0 && <ul className="divide-y divide-line">{unused.map(row)}</ul>}
        </>
      )}
    </section>
  );
}

function Marks({ p }: { p: PublicLineupPlayer }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-[13px] font-bold tabular-nums">
      {p.goals > 0 && (
        <span className="inline-flex items-center gap-0.5">
          <BallIcon size={14} />
          <span className="sr-only">Goals: </span>
          <span className={p.goals > 1 ? "" : "sr-only"}>{p.goals}</span>
        </span>
      )}
      {p.booked && !p.sentOff && <><CardIcon size={14} color="yellow" /><span className="sr-only">Booked</span></>}
      {p.sentOff && <><CardIcon size={14} color="red" /><span className="sr-only">Sent off</span></>}
      {p.subbedOn && (
        <span className="text-win">
          <span className="sr-only">Came on </span>
          <span aria-hidden="true">↑ </span>
          {p.onMinute !== null ? minuteLabel(p.onMinute, p.onExtra) : ""}
        </span>
      )}
      {p.subbedOff && (
        <span className="text-loss">
          <span className="sr-only">Went off </span>
          <span aria-hidden="true">↓ </span>
          {p.offMinute !== null ? minuteLabel(p.offMinute, p.offExtra) : ""}
        </span>
      )}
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
          <KitShirt kit={player.goalkeeper ? keeperKit(team.colors) : teamKit(team.colors)} number={player.shirtNumber} size={40} />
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

  const sides: Record<Side, PitchSide> = {
    home: { team: match.homeTeam, players: players(home, match.homeTeam), lineup: home },
    away: { team: match.awayTeam, players: players(away, match.awayTeam), lineup: away },
  };
  const openPlayer = (side: Side, shirt: number) => setOpen({ side, shirt });

  return (
    <div className="mx-auto grid max-w-[28rem] gap-3 lg:max-w-none lg:grid-cols-[28rem_minmax(0,1fr)] lg:items-start lg:gap-5">
      <div className="min-w-0 space-y-3">
        {started && (
          <div role="radiogroup" aria-label="Line-up view" className="grid grid-cols-2 rounded-full bg-subtle p-1 text-sm font-bold">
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
                className={`h-9 rounded-full transition-colors ${view === v ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover:text-ink"}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="-mx-3 overflow-hidden border-y border-line bg-surface shadow-card min-[500px]:mx-0 min-[500px]:rounded-card min-[500px]:border-x">
          <TeamBar team={match.awayTeam} formation={away?.formation ?? null} confirmed={!!away} predicted={!!away?.predicted} />
          <Pitch home={sides.home} away={sides.away} start={view === "start"} onOpen={openPlayer} />
          <TeamBar team={match.homeTeam} formation={home?.formation ?? null} confirmed={!!home} predicted={!!home?.predicted} />
        </div>
      </div>
      <Substitutions home={sides.home} away={sides.away} events={events} started={started} onOpen={openPlayer} />
      <PlayerSheet open={!!open && !!selected} onClose={() => setOpen(null)} team={selectedTeam} player={selected} events={events} />
    </div>
  );
}
