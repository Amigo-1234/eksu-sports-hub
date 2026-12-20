import { BookIcon, CalendarIcon, CapIcon, CheckIcon, HourglassIcon, LockIcon, PauseIcon, StarIcon } from "@/components/ui/icons";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { KickoffCountdown } from "@/components/match/KickoffCountdown";
import { BadgeShelf } from "@/components/predictions/BadgeShelf";
import { ExactCelebration } from "@/components/predictions/ExactCelebration";
import { FacultyPicker } from "@/components/predictions/FacultyPicker";
import { FacultyTable } from "@/components/predictions/FacultyTable";
import { JoinLeague } from "@/components/predictions/JoinLeague";
import { PollCard } from "@/components/predictions/PollCard";
import { LeagueTable } from "@/components/predictions/LeagueTable";
import { PredictCards, type PredictItem } from "@/components/predictions/PredictCards";
import { PredictionHistory } from "@/components/predictions/PredictionHistory";
import { RankMove } from "@/components/predictions/RankMove";
import { ShareLeague } from "@/components/predictions/ShareLeague";
import { EmptyState } from "@/components/ui/EmptyState";
import { TrophyIcon } from "@/components/ui/icons";
import { getCompetitions, getMatches, getNow } from "@/lib/data";
import {
  accuracy,
  badgesFrom,
  FACULTY_RULES,
  isVcCup,
  PREDICTION_RULES,
  shareText,
  VC_CUP,
  type FacultyBoard,
  type FanExtras,
  type FanPoll,
  type LeagueBoard,
  type LeagueTab,
  type PredictBoard,
} from "@/lib/fan/league";
import { fanRpc as rpc } from "@/lib/fan/server";
import { formatKickoff } from "@/lib/format";
import { deviceToken } from "@/lib/notifications/server";
import { absoluteUrl } from "@/lib/seo";
import type { MatchSummary } from "@/lib/types";

export const metadata: Metadata = {
  title: "Prediction League",
  description: "Predict EKSU match scores before kick-off, earn points, keep your streak and climb the leaderboard. VC Cup Prediction Challenge.",
  alternates: { canonical: "/predictions" },
};

/** Prediction League V2: predict upcoming matches, see your stats, history and the tables. */
export default async function PredictionsPage({ searchParams }: PageProps<"/predictions">) {
  const sp = await searchParams;
  const [competitions, upcoming, results, now, token] = await Promise.all([
    getCompetitions(),
    getMatches({ scope: "upcoming" }),
    getMatches({ scope: "results" }),
    getNow(),
    deviceToken(),
  ]);
  const vc = competitions.find(isVcCup) ?? null;
  const tab: LeagueTab = sp.tab === "all" ? "all" : sp.tab === "week" ? "week" : sp.tab === "faculty" ? "faculty" : vc ? "vc" : "week";
  const compId = tab === "vc" && vc ? vc.id : null;

  const [boardRaw, league, faculty, polls, extras] = await Promise.all([
    rpc<PredictBoard>("service_fan_predict_board", { p_token: token, p_competition_id: compId }),
    rpc<LeagueBoard>("service_fan_leaderboard", { p_period: tab === "week" ? "week" : "all", p_competition_id: compId, p_token: token, p_limit: 50 }),
    tab === "faculty" ? rpc<FacultyBoard>("service_fan_faculty_board", { p_token: token, p_competition_id: null }) : Promise.resolve(null),
    rpc<FanPoll[]>("service_fan_polls", { p_token: token, p_competition_id: vc?.id ?? null }),
    rpc<FanExtras>("service_fan_extras", { p_token: token }),
  ]);
  const paused = new Set(extras?.paused ?? []);

  // Before the board function exists (or if it fails), open matches still come from public fixtures.
  const board: PredictBoard | null =
    boardRaw ??
    (league
      ? {
          server_now: new Date(now).toISOString(),
          name: null,
          open: upcoming
            .filter((m) => m.status === "SCHEDULED" && Date.parse(m.kickoffAt) > now && Date.parse(m.kickoffAt) < now + 21 * 86_400_000 && (!compId || m.competitionId === compId))
            .slice(0, 24)
            .map((m) => ({ match_id: m.id, kickoff: m.kickoffAt, count: 0, mine: null })),
          history: [],
          stats: null,
          participants: league.players,
        }
      : null);
  const byId = new Map<string, MatchSummary>([...upcoming, ...results].map((m) => [m.id, m]));
  const serverNow = board ? Date.parse(board.server_now) : now;
  const team = (t: MatchSummary["homeTeam"]) => ({ id: t.id, name: t.name, shortName: t.shortName, code: t.code, colors: t.colors, crest: t.crest });
  const items: PredictItem[] = (board?.open ?? []).flatMap((o) => {
    const m = byId.get(o.match_id);
    if (!m || paused.has(m.competitionId)) return [];
    return [
      {
        matchId: m.id,
        kickoffAt: o.kickoff,
        label: [m.competition.shortName, m.round !== m.competition.shortName ? m.round : null, formatKickoff(o.kickoff, now)].filter(Boolean).join(" · "),
        home: team(m.homeTeam),
        away: team(m.awayTeam),
        count: o.count,
        mine: o.mine,
      },
    ];
  });
  const history = (board?.history ?? []).flatMap((h) => {
    const m = byId.get(h.match_id);
    return m ? [{ h, m }] : [];
  });
  const stats = board?.stats ?? null;
  const signedIn = Boolean(board?.name) || Boolean(league?.me);
  const vcTheme = tab === "vc";
  const vcCountdown = !VC_CUP.postponed && Date.parse(VC_CUP.startsAt) > serverNow;
  const acc = stats ? accuracy(stats.correct, stats.settled) : null;
  const badges = extras?.badges ? badgesFrom(extras.badges) : null;
  const exactHits = history
    .filter(({ h }) => h.state === "settled" && h.points === 3 && serverNow - Date.parse(h.kickoff) < 7 * 86_400_000)
    .map(({ h, m }) => ({ matchId: h.match_id, title: `${m.homeTeam.shortName} ${h.final_home}–${h.final_away} ${m.awayTeam.shortName}` }));
  const inviteUrl = absoluteUrl(vcTheme ? "/predictions?tab=vc" : "/predictions");
  const pausedHere = compId ? paused.has(compId) : false;

  const tabs: { id: LeagueTab; label: string }[] = [...(vc ? [{ id: "vc" as const, label: "VC Cup" }] : []), { id: "week", label: "This week" }, { id: "all", label: "All time" }, { id: "faculty", label: "My faculty" }];

  return (
    <div className="mx-auto max-w-3xl">
      <section
        id="top"
        className={`relative overflow-hidden rounded-card px-5 pt-5 pb-4 text-white shadow-lg ${
          vcTheme ? "bg-gradient-to-br from-[#3d0d1e] via-[#6b1530] to-[#1a0710]" : "bg-gradient-to-br from-[#5a1226] via-[#761530] to-[#3d0d1e]"
        }`}
      >
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-accent-400 via-accent-500 to-accent-400" aria-hidden="true" />
        <p className="text-[12px] font-extrabold tracking-[0.18em] text-accent-400 uppercase">{vcTheme ? VC_CUP.fullName : "EKSU Sports Hub"}</p>
        <h1 className="mt-1 font-display text-3xl leading-none font-extrabold sm:text-4xl">{vcTheme ? "VC Cup Prediction Challenge" : "Prediction League"}</h1>
        <p className="mt-2 max-w-lg text-sm text-white/80">Call the score before kick-off. Climb the table. Bragging rights only.</p>
        <ul className="mt-3 flex flex-wrap gap-1.5 text-[12px] font-bold">
          <li className="rounded-full bg-white/10 px-2.5 py-1 ring-1 ring-white/15 inline-flex items-center gap-1.5"><StarIcon size={13} filled /> Exact score = 3</li>
          <li className="rounded-full bg-white/10 px-2.5 py-1 ring-1 ring-white/15 inline-flex items-center gap-1.5"><CheckIcon size={13} /> Right result = 1</li>
          <li className="rounded-full bg-white/10 px-2.5 py-1 ring-1 ring-white/15 inline-flex items-center gap-1.5"><LockIcon size={13} /> Locks at kick-off</li>
        </ul>
        {vcTheme && VC_CUP.postponed && items.length === 0 && (
          <p className="mt-4 rounded-xl bg-black/20 px-3 py-2.5 text-center text-[12px] font-extrabold tracking-[0.14em] text-white/80 uppercase ring-1 ring-white/10">
            VC Cup postponed · new date to be announced
          </p>
        )}
        {vcTheme && vcCountdown && (
          <div className="mt-4 rounded-xl bg-black/20 p-3 ring-1 ring-white/10">
            <p className="mb-2 text-center text-[11px] font-extrabold tracking-[0.16em] text-white/70 uppercase">
              VC Cup kicks off · 15 Dec, 10:00 am · {VC_CUP.venue}
            </p>
            <KickoffCountdown kickoffAt={VC_CUP.startsAt} serverNow={serverNow} />
          </div>
        )}
      </section>

      <nav aria-label="Leaderboard" className="sticky top-0 z-10 -mx-1 mt-3 mb-4 flex gap-1.5 overflow-x-auto bg-canvas/90 px-1 py-2 backdrop-blur">
        {tabs.map((x) => (
          <Link
            key={x.id}
            href={`/predictions?tab=${x.id}`}
            aria-current={x.id === tab ? "page" : undefined}
            className={`flex h-9 shrink-0 items-center rounded-full px-4 text-[13px] font-bold transition ${
              x.id === tab ? "bg-ink text-canvas" : "border border-line bg-surface text-ink-muted hover:text-ink"
            }`}
          >
            {x.label}
          </Link>
        ))}
      </nav>

      {!board || !league ? (
        <EmptyState icon={<TrophyIcon size={18} />} title="The Prediction League is not available right now" description="Try again in a moment." />
      ) : (
        <div className="space-y-7">
          {signedIn && exactHits.length > 0 && <ExactCelebration hits={exactHits} />}

          {signedIn && stats ? (
            <section aria-label="Your league stats">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                <Stat label="Points" value={stats.points} big />
                <Stat
                  label="Rank"
                  value={
                    <>
                      {stats.rank ? `#${stats.rank}` : "—"}
                      <RankMove scope={tab === "faculty" ? "all" : tab} rank={stats.rank} />
                    </>
                  }
                  sub={stats.participants ? `of ${stats.participants}` : "not ranked yet"}
                  big
                />
                <Stat label="Accuracy" value={acc != null ? `${acc}%` : "—"} sub={`${stats.correct}/${stats.settled} correct`} />
                <Stat label="Streak" value={stats.streak ? `${stats.streak} in a row` : "0"} />
                <Stat label="Predicted" value={stats.submitted} sub={`${stats.exact} exact`} />
                <Stat label="Upcoming" value={stats.upcoming} />
              </div>
              <p className="mt-2 text-xs text-ink-faint">
                Playing as <b className="text-ink-muted">{board.name}</b>
              </p>
              <div className="mt-3">
                <ShareLeague
                  text={shareText({ rank: stats.rank, points: stats.points, participants: stats.participants, vc: vcTheme, url: inviteUrl })}
                  url={inviteUrl}
                  cardHref={stats.submitted > 0 ? `/predictions/card${vcTheme ? "?vc=1" : ""}` : null}
                />
              </div>
            </section>
          ) : (
            <JoinLeague />
          )}

          <Section title={vcTheme ? "Predict the VC Cup" : "Predict now"} note={items.length ? `${items.length} open` : undefined}>
            {pausedHere ? (
              <Empty icon={<PauseIcon size={28} />} title="Predictions are paused" text="The organisers have paused predictions for this competition. Your points and picks are safe." />
            ) : items.length > 0 ? (
              <PredictCards items={items} serverNow={serverNow} signedIn={signedIn} />
            ) : vcTheme ? (
              <Empty
                icon={<CalendarIcon size={28} />}
                title="VC Cup fixtures are on the way"
                text="Predictions open here as soon as the organisers publish each match. Pick your nickname now so you're ready for the first kick-off."
                action={<CTA href="/news">Latest news</CTA>}
              />
            ) : (
              <Empty icon={<HourglassIcon size={28} />} title="No matches are open for predictions" text="The next fixtures appear here as soon as they're scheduled." action={<CTA href="/fixtures">See all fixtures</CTA>} />
            )}
          </Section>

          {tab === "faculty" ? (
            faculty ? (
              <>
                <Section title="Faculty Supporters" note="Fans' prediction points, not football results">
                  <div className="space-y-3">
                    <FacultyPicker faculties={faculty.faculties} me={faculty.me} signedIn={signedIn} />
                    <FacultyTable rows={faculty.rows} mine={faculty.me?.faculty_id ?? null} />
                    <p className="px-1 text-xs text-ink-faint">{FACULTY_RULES}</p>
                  </div>
                </Section>
                {faculty.me && (
                  <Section title={`Top ${faculty.me.name} fans`} note="Points earned for the faculty">
                    <LeagueTable data={{ period: "all", rows: faculty.my_faculty_fans, me: null, players: faculty.my_faculty_fans.length }} />
                  </Section>
                )}
              </>
            ) : (
              <Empty icon={<CapIcon size={28} />} title="Faculty Supporters is coming soon" text="Check back shortly." />
            )
          ) : (
            <Section title={tab === "vc" ? "VC Cup table" : tab === "week" ? "This week's table" : "All-time table"} note={`${league.players} ${league.players === 1 ? "player" : "players"}`}>
              <LeagueTable data={league} emptyAction={items.length ? <CTA href="#top">Make your first prediction ↑</CTA> : undefined} />
            </Section>
          )}

          {polls && polls.length > 0 && (
            <Section title="Fan polls" note="Opinion only">
              <div className="grid gap-3 sm:grid-cols-2">
                {polls.map((p) => (
                  <PollCard key={p.id} poll={p} />
                ))}
              </div>
            </Section>
          )}

          {signedIn && badges && (
            <Section title="Your badges" note={`${badges.filter((b) => b.earned).length} of ${badges.length}`}>
              <BadgeShelf badges={badges} />
            </Section>
          )}

          {history.length > 0 && (
            <Section title="Your predictions" note="You vs the final score">
              <PredictionHistory items={history} />
            </Section>
          )}

          <details className="group rounded-card border border-line bg-surface p-4">
            <summary className="cursor-pointer list-none font-bold marker:hidden [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-2"><BookIcon size={17} className="text-brand-fg" />How the league works</span> <span className="font-normal text-ink-faint group-open:hidden">— tap to read</span>
            </summary>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-ink-muted">
              {PREDICTION_RULES.map((r) => (
                <li key={r}>{r}</li>
              ))}
              <li>Weeks start on Monday (WAT). Ties are split by exact scores.</li>
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-extrabold">{title}</h2>
        {note && <span className="text-xs font-bold text-ink-faint">{note}</span>}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, sub, big }: { label: string; value: ReactNode; sub?: string; big?: boolean }) {
  return (
    <div className={`rounded-card border px-3 py-2.5 ${big ? "border-brand-200 bg-brand-50" : "border-line bg-surface"}`}>
      <p className="text-[10px] font-extrabold tracking-wide text-ink-muted uppercase">{label}</p>
      <p className="mt-0.5 font-display text-2xl leading-none font-extrabold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 truncate text-[11px] text-ink-faint">{sub}</p>}
    </div>
  );
}

function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-line-strong bg-surface px-5 py-7 text-center">
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-subtle text-brand-fg" aria-hidden="true">
        {icon}
      </span>
      <p className="mt-2 font-display text-lg font-extrabold">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-ink-muted">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

function CTA({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex h-10 items-center rounded-lg bg-brand-700 px-4 text-sm font-extrabold text-white hover:bg-brand-800">
      {children}
    </Link>
  );
}
