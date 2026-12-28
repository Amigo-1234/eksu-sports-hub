"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { KitShirt } from "@/components/lineup/KitShirt";
import { MatchCardList } from "@/components/match/MatchList";
import { MatchTabs } from "@/components/match/MatchTabs";
import { TeamPicker } from "@/components/myteams/MyTeamsSection";
import { MyTeamStar } from "@/components/myteams/MyTeamStar";
import { useIsStarred, useMyTeams } from "@/components/myteams/my-teams";
import { TeamCrest } from "@/components/team/TeamCrest";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { BallIcon, BellIcon, StarIcon, UsersIcon } from "@/components/ui/icons";
import { teamKit } from "@/lib/colors";
import { favouriteGames, type FavouriteDetails } from "@/lib/favourites";
import { teamCardMatch } from "@/lib/match";
import type { PickerData, PickerTeam } from "@/lib/picker";
import { POSITION_NAMES } from "@/lib/players";
import { FavouriteStar } from "./FavouriteStar";
import { favouriteMatches, favouritePlayers } from "./store";

/** Favourites: the matches, teams and players starred in this browser. */
export function FavouritesView({ teams, groups, matches, serverNow }: PickerData & { serverNow: number }) {
  const [picking, setPicking] = useState(false);
  const [ready, setReady] = useState(false);
  // Stars are known only in the browser: until then, a neutral placeholder instead of "nothing here".
  // eslint-disable-next-line react-hooks/set-state-in-effect -- one switch after hydration
  useEffect(() => setReady(true), []);

  const byId = new Map(teams.map((t) => [t.id, t]));
  const teamIds = useMyTeams();
  const matchIds = favouriteMatches.useIds();
  const playerIds = favouritePlayers.useIds();
  const { data, failed, retry } = useDetails(matchIds, playerIds);

  const myTeams = teamIds.map((id) => byId.get(id)).filter((t): t is PickerTeam => !!t);
  const starred = (data?.matches ?? []).filter((m) => matchIds.includes(m.id));
  const teamGames = myTeams.map((t) => teamCardMatch(matches, t.id)).filter((m) => m !== undefined);
  const games = favouriteGames([...teamGames, ...starred], serverNow);
  const players = (data?.players ?? []).filter((p) => playerIds.includes(p.id));

  const waiting = !ready || (!data && !failed && matchIds.length + playerIds.length > 0);
  const error = failed && (
    <p role="alert" className="mb-3 flex items-center justify-between gap-3 rounded-card border border-line bg-surface px-3 py-2 text-sm">
      Your starred games and players could not be loaded.
      <button type="button" onClick={retry} className="h-9 shrink-0 rounded-full border border-line-strong px-4 font-bold">Try again</button>
    </p>
  );

  const gamesPanel = waiting ? (
    <Loading />
  ) : (
    <>
      {error}
      {games.live.length + games.next.length + games.past.length === 0 ? (
        <Empty icon={<BallIcon size={26} />} title="No favourite games yet" text="Tap the star beside any match, or add your team and its games show here.">
          <PickButton onClick={() => setPicking(true)} />
          <Link href="/matches" className={secondary}>See all games</Link>
        </Empty>
      ) : (
        <div className="space-y-4">
          {([["Live", games.live], ["Coming up", games.next], ["Earlier", games.past]] as const).map(([title, list]) =>
            list.length ? (
              <section key={title} aria-label={title}>
                <h2 className={`mb-1.5 px-1 text-[13px] font-bold ${title === "Live" ? "text-live" : "text-ink-muted"}`}>{title}</h2>
                <MatchCardList matches={list} serverNow={serverNow} />
              </section>
            ) : null,
          )}
        </div>
      )}
    </>
  );

  const teamsPanel = !ready ? (
    <Loading />
  ) : myTeams.length === 0 ? (
    <Empty icon={<StarIcon size={26} />} title="No favourite teams yet" text="Pick your faculty, department or club and its matches come first.">
      <PickButton onClick={() => setPicking(true)} />
    </Empty>
  ) : (
    <ul className={sheet}>
      {myTeams.map((t) => (
        <TeamRow key={t.id} team={t} />
      ))}
    </ul>
  );

  const playersPanel = waiting ? (
    <Loading />
  ) : (
    <>
      {error}
      {players.length === 0 ? (
        !failed && (
          <Empty icon={<UsersIcon size={26} />} title="No favourite players yet" text="Open a player's profile and tap the star.">
            <Link href="/players" className={primary}>Find players</Link>
          </Empty>
        )
      ) : (
        <ul className={sheet}>
          {players.map((p) => (
            <li key={p.id} className="flex items-center gap-1 pr-1.5 hover:bg-subtle">
              <Link href={p.path} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 pl-3">
                <KitShirt kit={teamKit(p.team?.colors ?? { primary: "#761530", secondary: "#ffffff" })} number={p.shirtNumber} size={40} />
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold">{p.name}</span>
                  <span className="block truncate text-[13px] text-ink-muted">
                    {[p.team?.name, p.position ? POSITION_NAMES[p.position] : null].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </Link>
              <FavouriteStar kind="player" id={p.id} name={p.name} size={22} className="size-11" />
            </li>
          ))}
        </ul>
      )}
    </>
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Favourites"
        actions={
          <button type="button" onClick={() => setPicking(true)} aria-label="Add teams" className="grid size-11 place-items-center rounded-full text-ink hover:bg-subtle">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        }
      />
      <MatchTabs
        label="Favourites"
        tabs={[
          { id: "games", label: "Games", content: gamesPanel },
          { id: "teams", label: "Teams", content: teamsPanel },
          { id: "players", label: "Players", content: playersPanel },
        ]}
      />
      <p className="mt-5 px-1 text-xs text-ink-faint">Favourites are kept on this device only.</p>
      <TeamPicker open={picking} onClose={() => setPicking(false)} teams={byId} groups={groups} />
    </div>
  );
}

const sheet = "divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card";
const primary = "inline-flex h-11 items-center rounded-full bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-600";
const secondary = "inline-flex h-11 items-center rounded-full border border-line-strong px-5 text-sm font-bold hover:bg-subtle";

function PickButton({ onClick }: { onClick: () => void }) {
  return <button type="button" onClick={onClick} className={primary}>Pick teams</button>;
}

function TeamRow({ team }: { team: PickerTeam }) {
  const on = useIsStarred(team.id);
  return (
    <li className="flex items-center gap-1 pr-1.5 hover:bg-subtle">
      <Link href={`/teams/${team.id}`} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 pl-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white ring-1 ring-black/10">
          <TeamCrest team={team} size="md" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold">{team.name}</span>
          {!on && (
            <span className="flex items-center gap-1 text-[13px] text-ink-muted">
              <BellIcon size={13} filled /> You get alerts for this team
            </span>
          )}
        </span>
      </Link>
      <MyTeamStar teamId={team.id} teamName={team.name} compact />
    </li>
  );
}

function Empty({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span aria-hidden="true" className="grid size-16 place-items-center rounded-full bg-subtle text-ink-muted">{icon}</span>
      <p className="mt-4 text-[17px] font-bold">{title}</p>
      <p className="mt-1 max-w-xs text-sm text-ink-muted">{text}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}

function Loading() {
  return (
    <div role="status" className={sheet}>
      <span className="sr-only">Loading favourites…</span>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex h-16 items-center gap-3 px-3">
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
      ))}
    </div>
  );
}

/** Details of starred matches and players. Asked again only when something new is starred. */
function useDetails(matchIds: string[], playerIds: string[]) {
  const [data, setData] = useState<FavouriteDetails | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const query = matchIds.length + playerIds.length ? `m=${[...matchIds].sort().join(",")}&p=${[...playerIds].sort().join(",")}` : "";
  useEffect(() => {
    if (!query) return;
    const ctrl = new AbortController();
    fetch(`/api/favourites?${query}`, { signal: ctrl.signal, cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<FavouriteDetails>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        setData(d);
        setFailed(false);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      });
    return () => ctrl.abort();
  }, [query, attempt]);
  return { data, failed, retry: () => { setFailed(false); setAttempt((n) => n + 1); } };
}
