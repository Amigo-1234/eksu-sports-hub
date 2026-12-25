import { GoArrow } from "@/components/ui/GoArrow";
import { CapIcon, TargetIcon } from "@/components/ui/icons";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { KickoffCountdown } from "@/components/match/KickoffCountdown";
import { MatchCardList } from "@/components/match/MatchList";
import { NewsTile } from "@/components/news/NewsTiles";
import { FacultyTable } from "@/components/predictions/FacultyTable";
import { LeagueTable } from "@/components/predictions/LeagueTable";
import { PollCard } from "@/components/predictions/PollCard";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { DATA_SOURCE_KIND, getCompetition, getMatches, getNow } from "@/lib/data";
import { isVcCup, VC_CUP, type FacultyBoard, type FanPoll, type LeagueBoard } from "@/lib/fan/league";
import { allStories } from "@/lib/news/dashboard";
import { storyItems } from "@/lib/news/source";
import { deviceToken } from "@/lib/notifications/server";
import { serviceClient } from "@/lib/registration/server";
import { isLive } from "@/lib/status";

export async function generateMetadata({ params }: PageProps<"/competitions/[id]/fans">): Promise<Metadata> {
  const c = await getCompetition((await params).id);
  if (!c) return { title: "Fan Zone", robots: { index: false } };
  return {
    title: `${c.name} Fan Zone`,
    description: `Predictions, faculty supporters, polls, fixtures and news for ${c.name} on EKSU Sports Hub.`,
    alternates: { canonical: `/competitions/${c.id}/fans` },
  };
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T | null> {
  const db = DATA_SOURCE_KIND === "live" ? serviceClient() : null;
  if (!db) return null;
  const { data, error } = await db.rpc(fn, args);
  return error ? null : (data as T);
}

/** Competition Fan Zone: countdown, live, next fixtures, predictions, faculty supporters, polls, news. */
export default async function CompetitionFans({ params }: PageProps<"/competitions/[id]/fans">) {
  const { id } = await params;
  const competition = await getCompetition(id);
  if (!competition) notFound();
  const vc = isVcCup(competition);
  const token = await deviceToken();
  const [matches, now, stories, league, faculty, polls] = await Promise.all([
    getMatches({ competitionId: id }),
    getNow(),
    allStories().catch(() => []),
    rpc<LeagueBoard>("service_fan_leaderboard", { p_period: "all", p_competition_id: id, p_token: token, p_limit: 5 }),
    vc ? rpc<FacultyBoard>("service_fan_faculty_board", { p_token: token, p_competition_id: null }) : Promise.resolve(null),
    rpc<FanPoll[]>("service_fan_polls", { p_token: token, p_competition_id: id }),
  ]);
  const live = matches.filter((m) => isLive(m.status));
  const next = matches.filter((m) => m.status === "SCHEDULED" && Date.parse(m.kickoffAt) > now).sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt)).slice(0, 4);
  const ids = new Set(matches.map((m) => m.id));
  const news = await storyItems(stories.filter((s) => s.competitionId === id || (s.matchId && ids.has(s.matchId))).slice(0, 3));
  const showCountdown = vc && !VC_CUP.postponed && Date.parse(VC_CUP.startsAt) > now;
  const showPostponed = vc && VC_CUP.postponed && next.length === 0;
  const predictHref = vc ? "/predictions?tab=vc" : "/predictions";

  return (
    <div className="space-y-7">
      <section className="relative overflow-hidden rounded-card bg-gradient-to-br from-[#3d0d1e] via-[#6b1530] to-[#1a0710] px-5 py-5 text-white shadow-lg">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-accent-400 via-accent-500 to-accent-400" aria-hidden="true" />
        <p className="text-[12px] font-extrabold tracking-[0.18em] text-accent-400 uppercase">{vc ? "The VC Cup is more than a tournament" : competition.name}</p>
        <h2 className="mt-1 font-display text-3xl leading-none font-extrabold">Fan Zone</h2>
        <p className="mt-2 max-w-lg text-sm text-white/80">
          {vc ? "Back your faculty, call the scores and have your say. Every prediction counts for the faculty you support." : "Call the scores, have your say and follow every match."}
        </p>
        {showPostponed && (
          <p className="mt-4 rounded-xl bg-black/20 px-3 py-2.5 text-center text-[12px] font-extrabold tracking-[0.14em] text-white/80 uppercase ring-1 ring-white/10">
            VC Cup postponed · new date to be announced
          </p>
        )}
        {showCountdown && (
          <div className="mt-4 rounded-xl bg-black/20 p-3 ring-1 ring-white/10">
            <p className="mb-2 text-center text-[11px] font-extrabold tracking-[0.16em] text-white/70 uppercase">Kick-off · 15 Dec, 10:00 am · {VC_CUP.venue}</p>
            <KickoffCountdown kickoffAt={VC_CUP.startsAt} serverNow={now} />
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={predictHref} className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm font-extrabold text-brand-700 hover:bg-white/90">
            <TargetIcon size={16} />
            Predict the scores
          </Link>
          {vc && (
            <Link href="/predictions?tab=faculty" className="inline-flex h-10 items-center rounded-lg bg-white/10 px-4 text-sm font-extrabold ring-1 ring-white/20 hover:bg-white/15 gap-2">
              <CapIcon size={16} />
              Back your faculty
            </Link>
          )}
        </div>
      </section>

      {live.length > 0 && (
        <section aria-labelledby="fz-live">
          <SectionHeader id="fz-live" title="Live now" />
          <MatchCardList matches={live} serverNow={now} />
        </section>
      )}

      <section aria-labelledby="fz-next">
        <SectionHeader id="fz-next" title="Coming up" href={`/competitions/${id}/fixtures`} linkLabel="All fixtures" />
        {next.length > 0 ? (
          <MatchCardList matches={next} serverNow={now} />
        ) : (
          <p className="rounded-card border border-dashed border-line-strong bg-surface px-4 py-5 text-center text-sm text-ink-muted">
            {vc ? "Fixtures appear here as soon as the organisers publish them." : "No upcoming fixtures yet."}
          </p>
        )}
      </section>

      {faculty && (
        <section aria-labelledby="fz-fac">
          <SectionHeader id="fz-fac" title="Faculty Supporters" href="/predictions?tab=faculty" linkLabel="Full table" />
          <FacultyTable rows={faculty.rows.slice(0, 5)} mine={faculty.me?.faculty_id ?? null} />
          <p className="mt-2 text-xs text-ink-faint">Ranked by fans&apos; prediction points — separate from the football standings.</p>
        </section>
      )}

      {league && (
        <section aria-labelledby="fz-pred">
          <SectionHeader id="fz-pred" title="Top predictors" href={predictHref} linkLabel="Prediction League" />
          <LeagueTable data={league} emptyAction={<Link href={predictHref} className="inline-flex h-10 items-center rounded-lg bg-brand-700 px-4 text-sm font-extrabold text-white">Make a prediction</Link>} />
        </section>
      )}

      {polls && polls.length > 0 && (
        <section aria-labelledby="fz-polls">
          <SectionHeader id="fz-polls" title="Have your say" />
          <div className="grid gap-3 sm:grid-cols-2">
            {polls.map((p) => (
              <PollCard key={p.id} poll={p} />
            ))}
          </div>
        </section>
      )}

      {news.length > 0 && (
        <section aria-labelledby="fz-news">
          <SectionHeader id="fz-news" title="Latest news" href={`/competitions/${id}/news`} linkLabel="All news" />
          <ul className="grid gap-3 sm:grid-cols-3">
            {news.map((n) => (
              <li key={n.id}>
                <NewsTile item={n} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <nav aria-label="More" className="flex flex-wrap gap-2">
        {[
          [competition.format === "league" ? "Table" : "Bracket", competition.format === "league" ? `/competitions/${id}/table` : `/competitions/${id}`],
          ["Stats", `/competitions/${id}/scorers`],
          ["Teams", `/competitions/${id}/teams`],
        ].map(([label, href]) => (
          <Link key={label} href={href} className="inline-flex h-9 items-center rounded-full border border-line bg-surface px-4 text-[13px] font-bold text-ink-muted hover:text-ink">
            {label}<GoArrow />
          </Link>
        ))}
      </nav>
    </div>
  );
}
