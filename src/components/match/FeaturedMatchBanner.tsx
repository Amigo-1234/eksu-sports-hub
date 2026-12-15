import Link from "next/link";
import { TeamCrest } from "@/components/team/TeamCrest";
import { KickoffCountdown } from "@/components/match/KickoffCountdown";
import { LiveDot } from "@/components/match/MatchStatusLabel";
import { CalendarIcon, ClockIcon, MapPinIcon, TrophyIcon } from "@/components/ui/icons";
import { featuredHeading } from "@/lib/featured-match";
import { formatTime } from "@/lib/format";
import { matchHref } from "@/lib/match";
import { predictionPrizeFor } from "@/lib/prediction-prizes";
import { isLive, showsScore } from "@/lib/status";
import type { MatchSummary } from "@/lib/types";

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Lagos" });
const DAY_KEY = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" });

function TeamSide({ team, side }: { team: MatchSummary["homeTeam"]; side: "Home" | "Away" }) {
  return (
    <div className="relative flex min-w-0 flex-col items-center justify-center gap-2 overflow-hidden px-2 pt-5 pb-6 text-center" style={{ backgroundColor: team.colors.primary }}>
      {/* darken the club colour so white type always reads, fading into the card */}
      <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,12,22,.45)_0%,rgba(8,12,22,.72)_55%,#0b1220_100%)]" />
      <span className="relative rounded-full bg-white/95 p-1.5 shadow-sm">
        <TeamCrest team={team} size="lg" />
      </span>
      <span className="relative line-clamp-2 max-w-[11rem] font-display text-[15px] leading-tight font-extrabold tracking-[0.02em] uppercase sm:text-lg">{team.name}</span>
      <span className="relative text-[10px] font-bold tracking-[0.22em] text-white/60 uppercase">{side}</span>
    </div>
  );
}

/** Homepage spotlight for one match (see src/lib/featured-match.ts): a matchday ticket in both clubs' colours. */
export function FeaturedMatchBanner({
  match,
  kicker,
  storyId,
  serverNow,
}: {
  match: MatchSummary;
  kicker: string;
  storyId?: string;
  serverNow: number;
}) {
  const live = isLive(match.status);
  const scored = showsScore(match.status) && match.score;
  const upcoming = match.status === "SCHEDULED";
  const finished = match.status === "FULL_TIME";
  const today = DAY_KEY.format(new Date(match.kickoffAt)) === DAY_KEY.format(new Date(serverNow));
  const prize = upcoming ? predictionPrizeFor(match.id) : null;
  const competition = match.competition.name.replace(/\s*\(.*\)\s*$/, "");
  const chip = live
    ? { text: "Live", cls: "bg-live text-white" }
    : finished
      ? { text: "Full-time", cls: "bg-white text-[#0b1220]" }
      : upcoming && today
        ? { text: "Today", cls: "bg-[#e8b84a] text-[#0b1220]" }
        : upcoming
          ? { text: DAY.format(new Date(match.kickoffAt)), cls: "bg-white/10 text-white" }
          : null;

  return (
    <section
      aria-label={`Featured match: ${match.homeTeam.name} versus ${match.awayTeam.name}`}
      className="mb-4 overflow-hidden rounded-[20px] bg-[#0b1220] text-white shadow-card"
    >
      {/* header: competition + state */}
      <div className="flex items-center gap-3 border-b border-white/10 px-4 py-2.5 sm:px-5">
        <span className="grid size-7 shrink-0 place-items-center rounded-md bg-white/10 text-[#e8b84a]" aria-hidden="true">
          <TrophyIcon size={15} />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate font-display text-[13px] font-extrabold tracking-[0.14em] text-[#e8b84a] uppercase">{featuredHeading(match.status, kicker)}</p>
          <p className="truncate text-[11px] font-semibold text-white/55">{competition}</p>
        </div>
        {chip && (
          <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold tracking-[0.1em] uppercase ${chip.cls}`}>
            {live && <LiveDot />}
            {chip.text}
          </span>
        )}
      </div>

      {/* the two clubs, face to face */}
      <Link href={matchHref(match.id)} className="relative grid grid-cols-2 focus-visible:outline-2 focus-visible:outline-[#e8b84a]">
        <TeamSide team={match.homeTeam} side="Home" />
        <TeamSide team={match.awayTeam} side="Away" />
        <span className="absolute top-1/2 left-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center">
          {scored ? (
            <span className="rounded-xl bg-[#0b1220] px-3 py-1.5 font-display text-[34px] leading-none font-extrabold tabular-nums ring-1 ring-white/15 sm:text-[42px]">
              {match.score!.home}
              <span className="px-1.5 text-white/40">–</span>
              {match.score!.away}
            </span>
          ) : (
            <span className="grid size-12 place-items-center rounded-full bg-[#0b1220] font-display text-base font-extrabold tracking-[0.08em] text-[#e8b84a] ring-1 ring-white/15 sm:size-14 sm:text-lg">
              VS
            </span>
          )}
        </span>
      </Link>

      {/* ticket details */}
      <dl className="grid grid-cols-3 divide-x divide-white/10 border-y border-white/10 bg-white/[.03] text-center">
        {[
          { icon: <CalendarIcon size={14} />, k: "Date", v: today ? "Today" : DAY.format(new Date(match.kickoffAt)) },
          { icon: <ClockIcon size={14} />, k: "Kick-off", v: `${formatTime(match.kickoffAt)} WAT` },
          { icon: <MapPinIcon size={14} />, k: "Venue", v: !match.venue || match.venue.id === "tbc" ? "TBC" : match.venue.name },
        ].map((f) => (
          <div key={f.k} className="min-w-0 px-2 py-2.5">
            <dt className="flex items-center justify-center gap-1 text-[10px] font-bold tracking-[0.16em] text-white/50 uppercase">
              <span className="text-[#e8b84a]" aria-hidden="true">
                {f.icon}
              </span>
              {f.k}
            </dt>
            <dd className="mt-0.5 truncate font-display text-[15px] font-extrabold uppercase sm:text-base">{f.v}</dd>
          </div>
        ))}
      </dl>

      <div className="px-4 pt-3.5 pb-4 sm:px-5">
        {upcoming && (
          <div className="flex flex-col items-center gap-2">
            <p className="text-[10px] font-bold tracking-[0.22em] text-white/50 uppercase">Kick-off in</p>
            <KickoffCountdown kickoffAt={match.kickoffAt} serverNow={serverNow} />
          </div>
        )}

        {prize && (
          <Link
            href={`${matchHref(match.id)}?tab=fans`}
            className="mt-3 flex items-center justify-center gap-2 rounded-lg bg-white/[.06] px-3 py-2 text-center text-sm font-bold ring-1 ring-white/10 hover:bg-white/10"
          >
            <TrophyIcon size={15} className="shrink-0 text-[#e8b84a]" />
            <span>
              Predict the exact score &amp; win a prize · <span className="text-[#e8b84a]">sponsored by {prize.sponsor}</span>
            </span>
          </Link>
        )}

        <div className={`mt-3.5 grid gap-2 ${upcoming || storyId ? "grid-cols-2" : "grid-cols-1"}`}>
          <Link
            href={matchHref(match.id)}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-white px-4 text-sm font-extrabold text-[#0b1220] hover:bg-white/90"
          >
            {live ? "Follow live" : finished ? "Full-time report" : "Match centre"}
          </Link>
          {upcoming ? (
            <Link
              href={`${matchHref(match.id)}?tab=fans`}
              className="inline-flex h-11 items-center justify-center rounded-xl bg-white/10 px-4 text-sm font-extrabold text-white ring-1 ring-white/15 hover:bg-white/15"
            >
              Predict the score
            </Link>
          ) : (
            storyId && (
              <Link
                href={`/news/${storyId}`}
                className="inline-flex h-11 items-center justify-center rounded-xl bg-white/10 px-4 text-sm font-extrabold text-white ring-1 ring-white/15 hover:bg-white/15"
              >
                Read the story
              </Link>
            )
          )}
        </div>
        {upcoming && (
          <div className="mt-2.5 flex items-center justify-center gap-4 text-[13px] font-semibold text-white/70">
            <Link href={`${matchHref(match.id)}?tab=lineups`} className="underline-offset-2 hover:text-white hover:underline">
              Predicted line-ups
            </Link>
            {storyId && (
              <Link href={`/news/${storyId}`} className="underline-offset-2 hover:text-white hover:underline">
                Read the preview
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
