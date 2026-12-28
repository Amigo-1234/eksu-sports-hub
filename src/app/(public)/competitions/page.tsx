import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CompetitionBadge } from "@/components/competition/CompetitionLinkList";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { ChevronRightIcon, HandshakeIcon, TrophyIcon } from "@/components/ui/icons";
import { groupCompetitions, type CompSummary } from "@/lib/competition-groups";
import { summarizeCompetitions } from "@/lib/competition-summary";
import { getCompetitions, getMatches, getNow, getSports } from "@/lib/data";
import { VC_CUP } from "@/lib/fan/league";
import { formatKickoff, formatShortDate } from "@/lib/format";
import type { Competition, MatchSummary } from "@/lib/types";
import { FreshPage } from "@/components/ui/FreshPage";

/* The same for everyone: served ready-made, rebuilt in the background (see the home page). */
export const dynamic = "force-static";
export const revalidate = 60;

export const metadata: Metadata = {
  title: "Leagues",
  description: "All EKSU football leagues, cups and friendlies on EKSU Sports Hub: fixtures, results, tables and top scorers.",
  alternates: { canonical: "/competitions" },
};

/** Leagues: the VC Cup up top, what's in season, other competitions, then friendlies folded away. */
export default async function CompetitionsPage() {
  const [sports, competitions, matches, now] = await Promise.all([getSports(), getCompetitions(), getMatches({ scope: "all" }), getNow()]);
  const comingSoon = sports.filter((s) => s.status === "coming_soon");
  const active = new Set(sports.filter((s) => s.status === "active").map((s) => s.id));

  const { summaries, nextMatch } = summarizeCompetitions(competitions.filter((c) => active.has(c.sportId)), matches, now);
  const g = groupCompetitions(summaries, now);
  const comp = new Map(competitions.map((c) => [c.id, c]));

  return (
    <>
      <FreshPage renderedAt={now} />
      <PageHeader title="Leagues" subtitle="Every EKSU league, cup and friendly: tables, fixtures, results and top scorers" />
      <div className="max-w-3xl space-y-7">
        {summaries.length === 0 && <EmptyState icon={<TrophyIcon size={18} />} title="No competitions yet" />}

        {g.featured && <Featured c={g.featured} next={nextMatch.get(g.featured.id) ?? null} now={now} />}

        {g.inSeason.length > 0 && (
          <Group title="In season" note="Live, coming up or played in the last two weeks">
            <div className="grid gap-3 sm:grid-cols-2">
              {g.inSeason.map((c) => (
                <CompCard key={c.id} c={c} competition={comp.get(c.id)!} next={nextMatch.get(c.id) ?? null} now={now} />
              ))}
            </div>
          </Group>
        )}

        {g.other.length > 0 && (
          <Group title="Leagues & cups">
            <CompRows list={g.other} competitions={comp} />
          </Group>
        )}

        {g.friendlies.length > 0 && (
          <details className="group rounded-card border border-line bg-surface shadow-card">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-subtle text-brand-fg" aria-hidden="true">
                <HandshakeIcon size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-[17px] leading-tight font-bold tracking-[0.02em] uppercase">Friendlies & one-off matches</span>
                <span className="block text-xs text-ink-muted">
                  {g.friendlies.length} match days{g.friendlies[0]?.last || g.friendlies[0]?.next ? ` · latest ${formatShortDate((g.friendlies[0].next ?? g.friendlies[0].last)!)}` : ""}
                </span>
              </span>
              <ChevronRightIcon size={18} className="shrink-0 text-ink-faint transition-transform group-open:rotate-90" />
            </summary>
            <div className="border-t border-line">
              <CompRows list={g.friendlies} competitions={comp} flat withDate />
            </div>
          </details>
        )}

        {comingSoon.length > 0 && (
          <section aria-labelledby="coming-soon" className="rounded-card border border-dashed border-line-strong px-4 py-3">
            <h2 id="coming-soon" className="text-xs font-bold tracking-wide text-ink-faint uppercase">
              Other sports coming soon
            </h2>
            <p className="mt-1 text-sm text-ink-muted">{comingSoon.map((s) => s.name).join(" · ")}</p>
          </section>
        )}
      </div>
    </>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2.5 flex items-baseline justify-between gap-3 px-1">
        <h2 className="font-display text-[19px] leading-none font-bold tracking-[0.02em] uppercase">{title}</h2>
        {note && <span className="text-right text-xs text-ink-faint">{note}</span>}
      </div>
      {children}
    </section>
  );
}

const formatLabel = (c: CompSummary) => (c.format === "league" ? "League" : "Cup");
const fixture = (m: MatchSummary) => `${m.homeTeam.shortName} v ${m.awayTeam.shortName}`;

/** The VC Cup, front and centre. Only the advertised opening is shown until fixtures are entered. */
function Featured({ c, next, now }: { c: CompSummary; next: MatchSummary | null; now: number }) {
  const notStarted = c.played === 0 && c.live === 0;
  const beforeStart = !VC_CUP.postponed && Date.parse(VC_CUP.startsAt) > now && notStarted;
  const links: [string, string][] = [
    [`/competitions/${c.id}`, "Overview"],
    [`/competitions/${c.id}/fixtures`, "Fixtures"],
    [`/competitions/${c.id}/table`, c.format === "league" ? "Table" : "Bracket"],
    [`/competitions/${c.id}/fans`, "Fan Zone"],
    ["/predictions?tab=vc", "Predict"],
  ];
  return (
    <section aria-label={c.name} className="relative overflow-hidden rounded-card bg-gradient-to-br from-[#5a1226] via-[#761530] to-[#3d0d1e] text-white shadow-lg">
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-accent-400 via-accent-500 to-accent-400" aria-hidden="true" />
      <Link href={`/competitions/${c.id}`} className="relative block px-5 pt-5 pb-4">
        <span className="flex items-center gap-2 text-[11px] font-extrabold tracking-[0.18em] text-accent-400 uppercase">
          <TrophyIcon size={14} /> {c.live > 0 ? <span className="rounded-full bg-live px-2 py-0.5 tracking-normal text-white">Live now</span> : "Featured"}
        </span>
        <span className="mt-1.5 block font-display text-[28px] leading-[1.02] font-extrabold uppercase">{c.name}</span>
        <span className="mt-1 block text-sm font-bold text-accent-400">{VC_CUP.name}</span>
        <span className="mt-3 block text-sm text-white/85">
          {VC_CUP.postponed && notStarted && !next
            ? "Postponed · new date to be announced"
            : beforeStart
            ? `Kicks off ${formatShortDate(VC_CUP.startsAt)}, 10:00 · ${VC_CUP.venue}`
            : next
              ? `Next: ${formatKickoff(next.kickoffAt, now)} · ${fixture(next)}`
              : c.played > 0
                ? `${c.played} ${c.played === 1 ? "match" : "matches"} played`
                : "Fixtures will appear here once published"}
        </span>
        <span className="mt-2 flex flex-wrap gap-1.5 text-[12px] font-bold">
          <Chip dark>{formatLabel(c)}</Chip>
          {c.teams > 0 && <Chip dark>{c.teams} teams</Chip>}
        </span>
      </Link>
      <nav aria-label={`${c.shortName || c.name} sections`} className="relative flex gap-1.5 overflow-x-auto border-t border-white/10 bg-black/15 px-4 py-3">
        {links.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className={`flex h-9 shrink-0 items-center rounded-full px-3.5 text-[13px] font-extrabold transition ${
              label === "Predict" ? "bg-accent-400 text-ink hover:bg-accent-300" : "bg-white/10 ring-1 ring-white/15 hover:bg-white/20"
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>
    </section>
  );
}

function CompCard({ c, competition, next, now }: { c: CompSummary; competition: Competition; next: MatchSummary | null; now: number }) {
  const pct = c.matches ? Math.round((c.played / c.matches) * 100) : 0;
  return (
    <Link
      href={`/competitions/${c.id}`}
      className="group flex flex-col rounded-card border border-line bg-surface p-4 shadow-card transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md motion-reduce:hover:translate-y-0"
    >
      <span className="flex items-start gap-3">
        <CompetitionBadge competition={competition} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] leading-snug font-extrabold">{c.name}</span>
          <span className="mt-1 flex flex-wrap gap-1.5 text-[11px] font-bold">
            {c.live > 0 && <span className="rounded-full bg-live px-2 py-0.5 text-white">● Live</span>}
            <Chip>{formatLabel(c)}</Chip>
            {c.teams > 0 && <Chip>{c.teams} teams</Chip>}
          </span>
        </span>
        <ChevronRightIcon size={18} className="mt-1 shrink-0 text-ink-faint transition group-hover:translate-x-0.5 group-hover:text-brand-fg" />
      </span>
      <span className="mt-3 border-t border-line pt-3 text-[13px]">
        {next ? (
          <>
            <span className="block text-[11px] font-extrabold tracking-wide text-ink-faint uppercase">Next · {formatKickoff(next.kickoffAt, now)}</span>
            <span className="block truncate font-semibold">{fixture(next)}</span>
          </>
        ) : (
          <span className="block text-ink-muted">{c.last ? `Last played ${formatShortDate(c.last)}` : "No fixtures yet"}</span>
        )}
      </span>
      {c.matches > 1 && (
        <span className="mt-3 flex items-center gap-2 text-[11px] font-bold text-ink-muted">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle" aria-hidden="true">
            <span className="block h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
          </span>
          {c.played}/{c.matches} played
        </span>
      )}
    </Link>
  );
}

function CompRows({ list, competitions, flat, withDate }: { list: CompSummary[]; competitions: Map<string, Competition>; flat?: boolean; withDate?: boolean }) {
  return (
    <ul className={`divide-y divide-line ${flat ? "" : "overflow-hidden rounded-card border border-line bg-surface shadow-card"}`}>
      {list.map((c) => {
        const when = c.next ?? c.last;
        return (
          <li key={c.id}>
            <Link href={`/competitions/${c.id}`} className="flex min-h-12 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-subtle">
              <CompetitionBadge competition={competitions.get(c.id)!} size={28} />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] leading-snug font-semibold">{c.name}</span>
                <span className="block text-xs text-ink-faint">
                  {[withDate && when ? formatShortDate(when) : null, formatLabel(c), c.matches ? `${c.matches} ${c.matches === 1 ? "match" : "matches"}` : null].filter(Boolean).join(" · ")}
                </span>
              </span>
              <ChevronRightIcon size={16} className="shrink-0 text-ink-faint" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Chip({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return <span className={`rounded-full px-2 py-0.5 ${dark ? "bg-white/10 ring-1 ring-white/15" : "bg-subtle text-ink-muted"}`}>{children}</span>;
}
