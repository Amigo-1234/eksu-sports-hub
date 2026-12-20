import Link from "next/link";
import { GoArrow } from "@/components/ui/GoArrow";
import { KickoffCountdown } from "@/components/match/KickoffCountdown";
import { formatLongDate, formatTime } from "@/lib/format";
import { matchHref, outcomeFor } from "@/lib/match";
import type { TeamIdentity } from "@/lib/team-identity";
import type { Competition, MatchSummary, Team } from "@/lib/types";

/** Competition name without internal suffixes such as "(EKSU Galacticos FA)". */
export const cleanCompetitionName = (n: string) => n.replace(/\s*\(.*\)\s*$/, "");

const verifiedVenue = (m: MatchSummary) => (m.venue && m.venue.id !== "tbc" && !/to be confirmed/i.test(m.venue.name) ? m.venue.name : null);

/** The latest completed match and the next genuinely scheduled one (never a past or postponed fixture). */
export function lastAndNext(results: MatchSummary[], upcoming: MatchSummary[], now: number) {
  const last = results
    .filter((m) => m.status === "FULL_TIME" && m.score)
    .sort((a, b) => Date.parse(b.kickoffAt) - Date.parse(a.kickoffAt))[0];
  const next = upcoming
    .filter((m) => m.status === "SCHEDULED" && Date.parse(m.kickoffAt) > now)
    .sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt))[0];
  return { last, next };
}

/** "a 3–0 win at home to Roms in the NLO Cup 2026/27 on Saturday 19 December 2026" */
export function resultPhrase(m: MatchSummary, teamId: string): string {
  const home = m.homeTeamId === teamId;
  const opp = home ? m.awayTeam.name : m.homeTeam.name;
  const gf = home ? m.score!.home : m.score!.away;
  const ga = home ? m.score!.away : m.score!.home;
  const o = outcomeFor(m, teamId);
  const what = o === "W" ? `a ${gf}–${ga} win` : o === "L" ? `a ${gf}–${ga} defeat` : `a ${gf}–${ga} draw`;
  return `${what} ${home ? "at home to" : "away to"} ${opp} in the ${cleanCompetitionName(m.competition.name)} on ${formatLongDate(m.kickoffAt)}`;
}

/** "away to Fountain FC in the ENS Unity Cup 2026 on Monday 21 December 2026 at 13:00 WAT" */
export function fixturePhrase(m: MatchSummary, teamId: string): string {
  const home = m.homeTeamId === teamId;
  const opp = home ? m.awayTeam.name : m.homeTeam.name;
  return `${home ? "at home to" : "away to"} ${opp} in the ${cleanCompetitionName(m.competition.name)} on ${formatLongDate(m.kickoffAt)} at ${formatTime(m.kickoffAt)} WAT`;
}

/** Plain-language summary of the team, built only from verified records. */
export function teamIntro(team: Team, identity: TeamIdentity | undefined, competitions: Competition[], recordLine: string | undefined, last: MatchSummary | undefined, next: MatchSummary | undefined): string[] {
  const kind = team.kind === "club" ? "football club" : team.kind === "department" ? "departmental football team" : "faculty football team";
  const where = identity?.institution ? ` from ${identity.institution.name} (${identity.institution.shortName}) in ${identity.institution.place}` : " covered by EKSU Sports Hub";
  const out = [`${team.name} is a ${kind}${where}.`];
  const comps = [...new Set(competitions.map((c) => cleanCompetitionName(c.name)))];
  if (comps.length) out.push(`${comps.length === 1 ? "They play in the" : "Their competitions on EKSU Sports Hub include the"} ${comps.slice(0, -1).join(", ")}${comps.length > 1 ? " and the " : ""}${comps[comps.length - 1]}.`);
  if (recordLine) out.push(recordLine);
  if (last) out.push(`Their latest result was ${resultPhrase(last, team.id)}.`);
  if (next) out.push(`Their next match is ${fixturePhrase(next, team.id)}.`);
  return out;
}

function MatchCard({ label, m, team, now, kind }: { label: string; m: MatchSummary; team: Team; now: number; kind: "last" | "next" }) {
  const home = m.homeTeamId === team.id;
  const venue = verifiedVenue(m);
  const o = kind === "last" ? outcomeFor(m, team.id) : null;
  const badge = o === "W" ? "bg-win text-white" : o === "L" ? "bg-loss text-white" : o === "D" ? "bg-ink-muted text-white" : "";
  return (
    <article aria-labelledby={`glance-${kind}`} className="flex flex-col rounded-card border border-line bg-surface p-3.5">
      <h3 id={`glance-${kind}`} className="text-[11px] font-bold tracking-[0.16em] text-ink-muted uppercase">
        {label}
      </h3>
      <p className="mt-1.5 font-display text-lg leading-tight font-extrabold">
        {m.homeTeam.name}{" "}
        {kind === "last" && m.score ? (
          <span className="tabular-nums">
            {m.score.home}–{m.score.away}
          </span>
        ) : (
          "v"
        )}{" "}
        {m.awayTeam.name}
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
        {o && <span className={`rounded px-1.5 py-0.5 text-[11px] font-extrabold ${badge}`}>{o === "W" ? "Won" : o === "L" ? "Lost" : "Drew"}</span>}
        <span>{home ? "Home" : "Away"}</span>
        <span aria-hidden="true">·</span>
        <span>{cleanCompetitionName(m.competition.name)}</span>
      </p>
      <p className="mt-1 text-sm">
        <time dateTime={m.kickoffAt}>
          {formatLongDate(m.kickoffAt)}
          {kind === "next" ? `, ${formatTime(m.kickoffAt)} WAT` : ""}
        </time>
        {venue ? ` · ${venue}` : kind === "next" ? " · Venue to be confirmed" : ""}
      </p>
      {kind === "next" && (
        <div className="mt-2.5 [&_[role=timer]>div]:bg-subtle [&_[role=timer]>div]:text-ink [&_[role=timer]>div]:ring-line [&_[role=timer]_span:last-child]:text-ink-muted">
          <KickoffCountdown kickoffAt={m.kickoffAt} serverNow={now} />
        </div>
      )}
      <Link href={matchHref(m.id)} className="group mt-auto inline-flex items-center self-start pt-2.5 text-sm font-bold text-brand-fg hover:underline">
        {kind === "last" ? "Match report, line-ups and stats" : "Match centre"}
        <GoArrow />
      </Link>
    </article>
  );
}

/** Who the team is, their latest result and next match: server-rendered for people and search engines. */
export function TeamAtAGlance({ team, identity, intro, last, next, now }: { team: Team; identity?: TeamIdentity; intro: string[]; last?: MatchSummary; next?: MatchSummary; now: number }) {
  const aka = identity?.aliases.filter((a) => a.toLowerCase() !== team.name.toLowerCase()) ?? [];
  return (
    <section aria-labelledby="t-glance" className="mt-3 space-y-3">
      <div className="rounded-card border border-line bg-surface p-4">
        <h2 id="t-glance" className="font-display text-lg font-extrabold uppercase">
          {team.name} at a glance
        </h2>
        <p className="mt-1.5 text-[15px] leading-relaxed">{intro.join(" ")}</p>
        {(aka.length > 0 || identity?.motto) && (
          <dl className="mt-2.5 grid gap-1 text-sm">
            {aka.length > 0 && (
              <div className="flex flex-wrap gap-x-1.5">
                <dt className="font-semibold text-ink-muted">Also known as:</dt>
                <dd>{aka.join(", ")}</dd>
              </div>
            )}
            {identity?.motto && (
              <div className="flex flex-wrap gap-x-1.5">
                <dt className="font-semibold text-ink-muted">Motto:</dt>
                <dd>{identity.motto}</dd>
              </div>
            )}
          </dl>
        )}
      </div>
      {(last || next) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {last && <MatchCard label="Last match" m={last} team={team} now={now} kind="last" />}
          {next ? (
            <MatchCard label="Next match" m={next} team={team} now={now} kind="next" />
          ) : (
            <article className="rounded-card border border-dashed border-line-strong bg-surface p-3.5 text-sm text-ink-muted">
              <h3 className="text-[11px] font-bold tracking-[0.16em] uppercase">Next match</h3>
              <p className="mt-1.5">No upcoming fixture is scheduled yet. It will appear here as soon as it is confirmed.</p>
            </article>
          )}
        </div>
      )}
    </section>
  );
}
