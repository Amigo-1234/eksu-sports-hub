import Link from "next/link";
import type { ReactNode } from "react";
import { MatchRow } from "@/components/match/MatchRow";
import { getMatch, getMatches, getNow, getPlayerLinks, getStandings, getTopScorers } from "@/lib/data";
import type { Question } from "@/lib/ask";
import { eventMinute } from "@/lib/events";
import { dateKey, formatKickoff } from "@/lib/format";
import { listMedia } from "@/lib/media/public";
import { matchHref, slimMatch } from "@/lib/match";
import { playerHref } from "@/lib/players";
import { teamPath } from "@/lib/seo";
import { isFinished } from "@/lib/status";
import type { Competition, MatchSummary, Team } from "@/lib/types";

type Asked = Exclude<Question, { kind: "player" }>;
const link = "font-bold text-brand-fg underline underline-offset-2";

/** The answer to a question typed into Search, read from the public match records, with links to the pages it came from. */
export async function AskAnswer({ question, teams, competitions }: { question: Asked; teams: Team[]; competitions: Competition[] }) {
  let body: ReactNode;
  try {
    body = await answer(question, teams, competitions);
  } catch (e) {
    console.error("[ask] could not answer:", e instanceof Error ? e.message : "unknown error");
    body = <p>The records could not be read just now. Try again in a moment.</p>;
  }
  return (
    <section aria-label="Answer" aria-live="polite" className="space-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
      {body}
    </section>
  );
}

function Matches({ list, now, dates = true }: { list: MatchSummary[]; now: number; dates?: boolean }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
      {list.map((m) => (
        <li key={m.id}>
          <MatchRow match={slimMatch(m)} serverNow={now} showCompetition showDate={dates} />
        </li>
      ))}
    </ul>
  );
}

const Choices = ({ items }: { items: { href: string; label: string }[] }) => (
  <ul className="flex flex-wrap gap-2">
    {items.map((x) => (
      <li key={x.href}>
        <Link href={x.href} className="inline-flex min-h-10 items-center rounded-full border border-line px-3.5 py-1.5 text-sm font-semibold hover:bg-subtle">
          {x.label}
        </Link>
      </li>
    ))}
  </ul>
);

const ASK: Record<Asked["kind"], (name: string) => string> = {
  next: (n) => `When do ${n} play next?`,
  last: (n) => `Last result ${n}`,
  scorers: (n) => `Who scored for ${n} last match?`,
  today: (n) => `${n} matches today`,
  tomorrow: (n) => `${n} matches tomorrow`,
  live: (n) => `${n} live`,
  table: (n) => `${n} table`,
  groups: (n) => `${n} groups`,
  topscorer: (n) => `Top scorer ${n}`,
  highlights: (n) => `${n} highlights`,
};

async function answer(q: Asked, teams: Team[], competitions: Competition[]): Promise<ReactNode> {
  const team = teams.find((t) => t.id === q.teamId);
  const comp = competitions.find((c) => c.id === q.competitionId);
  const again = (name: string) => ({ href: `/search?q=${encodeURIComponent(ASK[q.kind](name))}`, label: name });

  if (q.unknown) {
    const near = [...q.nearTeams.map((id) => teams.find((t) => t.id === id)?.name), ...q.nearCompetitions.map((id) => competitions.find((c) => c.id === id)?.name)].filter((x): x is string => !!x).slice(0, 8);
    return near.length ? (
      <>
        <p>Which one do you mean by “{q.unknown}”?</p>
        <Choices items={near.map(again)} />
      </>
    ) : (
      <p>There is no team or competition called “{q.unknown}” on EKSU Sports Hub.</p>
    );
  }

  const now = await getNow();
  const scope = { teamId: team?.id, competitionId: comp?.id };
  const who = team ? team.name : comp ? comp.name : null;

  switch (q.kind) {
    case "next": {
      const list = await getMatches({ scope: "upcoming", ...scope, limit: who ? 3 : 5 });
      const first = list[0];
      if (!first) return <p>No upcoming match is listed{who ? ` for ${who}` : ""} yet.</p>;
      const opponent = team && (first.homeTeamId === team.id ? first.awayTeam : first.homeTeam);
      return (
        <>
          <p>
            {opponent ? (
              <>
                {team.name} play <Link href={matchHref(first.id)} className={link}>{opponent.name}</Link> next: {formatKickoff(first.kickoffAt, now)}, {first.venue.name}.
              </>
            ) : (
              <>The next matches{who ? ` in ${who}` : ""}:</>
            )}
          </p>
          <Matches list={opponent ? list.slice(0, 1) : list} now={now} />
          {team && <Link href={teamPath(team)} className={link}>All {team.shortName} fixtures</Link>}
        </>
      );
    }
    case "last":
    case "scorers": {
      const list = (await getMatches({ scope: "results", ...scope, limit: 6 })).filter((m) => isFinished(m.status) && m.score);
      const m = list[0];
      if (!m) return <p>No result is recorded{who ? ` for ${who}` : ""} yet.</p>;
      if (q.kind === "last") {
        return (
          <>
            <p>
              {who ? `The last result for ${who}` : "The latest results"}:
            </p>
            <Matches list={who ? [m] : list.slice(0, 5)} now={now} />
          </>
        );
      }
      const [detail, dir] = await Promise.all([getMatch(m.id), getPlayerLinks()]);
      const goals = (detail?.events ?? []).filter((e) => e.type === "GOAL" || e.type === "PENALTY_GOAL" || e.type === "OWN_GOAL");
      const total = m.score!.home + m.score!.away;
      // Goals entered after the match all carry the 90th minute: those minutes are not real.
      const timed = !(goals.length >= 2 && goals.every((e) => e.minute >= 90));
      return (
        <>
          <p>{total === 0 ? "There were no goals in this match." : goals.length ? "Goals in the last match:" : "The scorers were not recorded for this match."}</p>
          {goals.length > 0 && (
            <ul className="space-y-1">
              {goals.map((e) => {
                const t = e.teamId === m.homeTeamId ? m.homeTeam : m.awayTeam;
                const href = e.player.name ? playerHref(dir, t.id, e.player.name) : undefined;
                return (
                  <li key={e.id}>
                    {timed && <span className="tabular-nums text-ink-muted">{eventMinute(e)} </span>}
                    {e.player.name ? href ? <Link href={href} className={link}>{e.player.name}</Link> : <b>{e.player.name}</b> : "Scorer not recorded"} ({t.shortName}
                    {e.type === "OWN_GOAL" ? ", own goal" : e.type === "PENALTY_GOAL" ? ", penalty" : ""})
                  </li>
                );
              })}
            </ul>
          )}
          {goals.length > 0 && goals.length < total && <p className="text-sm text-ink-muted">Not every goal in this match was recorded.</p>}
          <Matches list={[m]} now={now} />
        </>
      );
    }
    case "today":
    case "tomorrow":
    case "live": {
      const list = await getMatches(q.kind === "live" ? { scope: "live", ...scope } : { date: dateKey(q.kind === "today" ? now : now + 86_400_000), ...scope });
      const label = q.kind === "live" ? "live right now" : q.kind;
      if (!list.length) {
        return (
          <p>
            No {who ? `${who} ` : ""}match is {q.kind === "live" ? "live right now" : `listed for ${label}`}. <Link href="/matches" className={link}>See other days</Link>
          </p>
        );
      }
      return (
        <>
          <p>
            {list.length} match{list.length === 1 ? "" : "es"} {label}:
          </p>
          <Matches list={list.slice(0, 12)} now={now} dates={false} />
        </>
      );
    }
    case "highlights": {
      const { items, ok } = await listMedia({ kind: "VIDEO", teamId: team?.id, competitionId: comp?.id }, 1, 4);
      if (!ok || !items.length) return <p>No videos{who ? ` for ${who}` : ""} have been posted yet. <Link href="/media" className={link}>Open the Media Centre</Link></p>;
      return (
        <>
          <p>Latest videos{who ? ` for ${who}` : ""}:</p>
          <ul className="space-y-1.5">
            {items.map((x) => (
              <li key={x.slug}><Link href={`/media/${x.slug}`} className={link}>{x.title}</Link></li>
            ))}
          </ul>
        </>
      );
    }
    default: {
      // Tables, groups and top scorers need one competition.
      const page = q.kind === "topscorer" ? "" : "/table";
      let c = comp;
      const mine = team ? competitions.filter((x) => x.teamIds.includes(team.id)) : [];
      if (!c && mine.length === 1) c = mine[0];
      if (!c) {
        const pool = (mine.length ? mine : competitions).filter((x) => x.teamIds.length > 2 && !/friendl|novelty/i.test(x.name)).slice(0, 6);
        return (
          <>
            <p>Which competition?</p>
            <Choices items={pool.map((x) => again(x.shortName || x.name))} />
          </>
        );
      }
      const more = <Link href={`/competitions/${c.id}${page}`} className={link}>{page ? "Full table" : "Open the competition"}</Link>;
      if (q.kind === "topscorer") {
        const [top, dir] = await Promise.all([getTopScorers(c.id), getPlayerLinks()]);
        const first = top.filter((x) => x.rank === 1 && x.playerName);
        if (!first.length) return <p>No named goalscorers are recorded in {c.name} yet. {more}</p>;
        return (
          <>
            <p>
              Top scorer{first.length > 1 ? "s" : ""} in {c.name}, with {first[0].goals} goal{first[0].goals === 1 ? "" : "s"}:
            </p>
            <ul className="space-y-1">
              {first.slice(0, 8).map((x) => {
                const href = playerHref(dir, x.teamId, x.playerName);
                return <li key={`${x.teamId}-${x.playerName}`}>{href ? <Link href={href} className={link}>{x.playerName}</Link> : <b>{x.playerName}</b>} ({x.teamName})</li>;
              })}
            </ul>
            <p className="text-sm text-ink-muted">Counts only goals recorded with a player&rsquo;s name.</p>
            {more}
          </>
        );
      }
      const rows = await getStandings(c.id);
      if (!rows.length) return <p>{c.name} has no table yet. {more}</p>;
      const groups = [...new Set(rows.map((r) => r.group ?? ""))].sort();
      const played = rows.some((r) => r.played > 0);
      if (q.kind === "groups" && !groups[0]) return <p>{c.name} is not played in groups. {more}</p>;
      if (q.kind === "table" && !played) return <p>No match has been played in {c.name} yet, so nobody leads. {more}</p>;
      return (
        <>
          <p>{q.kind === "groups" ? `Groups in ${c.name}:` : groups.length > 1 ? `Leaders in ${c.name}:` : `${rows.find((r) => r.position === 1)?.team.name} lead ${c.name}.`}</p>
          <div className={groups.length > 1 ? "grid gap-3 sm:grid-cols-2" : ""}>
            {groups.map((g) => (
              <div key={g}>
                {g && <h3 className="text-sm font-extrabold">{g}</h3>}
                <ol className="mt-1 space-y-1 text-sm">
                  {rows
                    .filter((r) => (r.group ?? "") === g)
                    .sort((a, b) => a.position - b.position)
                    .slice(0, q.kind === "groups" ? 12 : groups.length > 1 ? 1 : 5)
                    .map((r) => (
                      <li key={r.teamId} className="flex justify-between gap-3">
                        <Link href={teamPath(r.team)} className="min-w-0 truncate hover:underline">
                          {played && <span className="tabular-nums text-ink-muted">{r.position}. </span>}
                          {r.team.name}
                        </Link>
                        {played && <span className="shrink-0 tabular-nums">{r.points} pts</span>}
                      </li>
                    ))}
                </ol>
              </div>
            ))}
          </div>
          {more}
        </>
      );
    }
  }
}
