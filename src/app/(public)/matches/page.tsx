import type { Metadata } from "next";
import Link from "next/link";
import { DateStrip } from "@/components/competition/DateStrip";
import { MatchesByCompetition } from "@/components/match/MatchList";
import { LiveDot } from "@/components/match/MatchStatusLabel";
import { LiveScoresProvider } from "@/components/realtime/LiveScores";
import { DemoNotice } from "@/components/ui/DemoNotice";
import { EmptyState } from "@/components/ui/EmptyState";
import { CalendarIcon } from "@/components/ui/icons";
import { LinkTabs } from "@/components/ui/LinkTabs";
import { PageHeader } from "@/components/ui/PageHeader";
import { DATA_SOURCE_KIND, getMatches, getMatchIndex, getNow } from "@/lib/data";
import { dayRange, validDay } from "@/lib/days";
import { param } from "@/lib/filters";
import { dateKey, formatDayLabel, formatLongDate } from "@/lib/format";
import { isLive } from "@/lib/status";

/*
 * All games, one day at a time (Africa/Lagos dates): live, finished and still
 * to come together. Fixtures and Results stay the full, numbered lists.
 */

export async function generateMetadata({ searchParams }: PageProps<"/matches">): Promise<Metadata> {
  const dated = param((await searchParams).date) !== undefined;
  return {
    title: "All games",
    description: "Every EKSU football match, day by day: live scores, today's games, results and upcoming fixtures across Ekiti State University competitions.",
    alternates: { canonical: "/matches" },
    // Single days are views of this page, not pages of their own.
    robots: dated ? { index: false, follow: true } : undefined,
  };
}

const longDay = (d: string) => formatLongDate(`${d}T12:00:00Z`);
const dayHref = (d: string, today: string) => (d === today ? "/matches" : `/matches?date=${d}`);

export default async function MatchesPage({ searchParams }: PageProps<"/matches">) {
  const now = await getNow();
  const today = dateKey(now);
  const day = validDay(param((await searchParams).date)) ?? today;
  const [matches, live, upcoming, results] = await Promise.all([
    getMatches({ date: day }),
    getMatches({ scope: "live" }),
    getMatchIndex("upcoming"),
    getMatchIndex("results"),
  ]);

  // Days with matches, oldest first; the strip never runs far past the first or last of them.
  const busy = [...new Set([...upcoming, ...results, ...live].map((m) => dateKey(m.kickoffAt)))].sort();
  const days = dayRange(day, today, busy, 7);
  const before = busy.filter((d) => d < day).at(-1);
  const after = busy.find((d) => d > day);

  // Nothing today: show the next match day below, instead of an empty screen.
  const nextGames = matches.length === 0 && day === today && after ? await getMatches({ date: after }) : [];

  // Matches in play first; otherwise kick-off order, as they arrive.
  const ordered = [...matches.filter((m) => isLive(m.status)), ...matches.filter((m) => !isLive(m.status))];

  return (
    <LiveScoresProvider enabled={DATA_SOURCE_KIND === "live"} renderedLiveIds={live.map((m) => m.id)}>
      <div className="mx-auto max-w-3xl">
        <PageHeader
          title="All games"
          subtitle={longDay(day)}
          actions={
            <Link
              href="/live"
              className={`flex h-9 items-center gap-2 rounded-full border px-4 text-[13px] font-bold ${live.length > 0 ? "border-live/40 bg-live-soft text-live" : "border-line-strong bg-surface text-ink-muted hover:text-ink"}`}
            >
              {live.length > 0 && <LiveDot />}
              Live{live.length > 0 ? ` (${live.length})` : ""}
            </Link>
          }
        />
        <LinkTabs label="Matches" tabs={[{ href: "/matches", label: "All games" }, { href: "/fixtures", label: "Fixtures" }, { href: "/results", label: "Results" }]} />
        <DateStrip base="/matches" days={days} selected={day} today={today} all={false} busy={busy.filter((d) => days.includes(d))} />
        <div className="mt-3">
          {ordered.length > 0 ? (
            <MatchesByCompetition matches={ordered} serverNow={now} />
          ) : (
            <EmptyState icon={<CalendarIcon size={18} />} title={`No games ${day === today ? "today" : "on this day"}`} description={nextGames.length > 0 ? undefined : "Days with a gold dot have matches."} />
          )}
        </div>
        {nextGames.length > 0 && (
          <section aria-labelledby="next-day" className="mt-5">
            <h2 id="next-day" className="mb-1.5 px-1 text-[13px] font-bold text-ink-muted">Next games: {formatDayLabel(after!, now)}</h2>
            <MatchesByCompetition matches={nextGames} serverNow={now} />
          </section>
        )}
        {(before || after || day !== today) && (
          <nav aria-label="Other match days" className="mt-3 flex flex-wrap gap-2 text-[13px] font-semibold">
            {before && (
              <Link href={dayHref(before, today)} rel="nofollow" className="flex h-10 items-center rounded-full border border-line bg-surface px-4 hover:bg-subtle">
                ← {formatDayLabel(before, now)}
              </Link>
            )}
            {day !== today && before !== today && after !== today && (
              <Link href="/matches" className="flex h-10 items-center rounded-full border border-line bg-surface px-4 hover:bg-subtle">
                Today
              </Link>
            )}
            {after && (
              <Link href={dayHref(after, today)} rel="nofollow" className="ml-auto flex h-10 items-center rounded-full border border-line bg-surface px-4 hover:bg-subtle">
                {formatDayLabel(after, now)} →
              </Link>
            )}
          </nav>
        )}
        <DemoNotice />
      </div>
    </LiveScoresProvider>
  );
}
