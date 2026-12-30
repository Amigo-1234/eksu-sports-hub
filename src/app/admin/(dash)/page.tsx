import { GoArrow } from "@/components/ui/GoArrow";
import type { Metadata } from "next";
import Link from "next/link";
import { LiveMatchCard } from "@/components/admin/LiveMatchCard";
import { MatchTable } from "@/components/admin/MatchTable";
import { Badge, btn, Card, Empty, PageTitle } from "@/components/admin/ui";
import { getDashboard } from "@/lib/admin/data/dashboard";
import { formatWatDateTime, serverNow } from "@/lib/admin/time";

export const metadata: Metadata = { title: "Dashboard" };

function Stat({ label, value, href, alert }: { label: string; value: number; href: string; alert?: boolean }) {
  return (
    <Link
      href={href}
      className={`group relative block overflow-hidden rounded-2xl border bg-surface p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:-translate-y-0.5 hover:shadow-md motion-reduce:hover:translate-y-0 ${
        alert && value > 0 ? "border-loss/30" : "border-line hover:border-brand-300"
      }`}
    >
      <span className={`absolute inset-x-0 top-0 h-1 ${alert && value > 0 ? "bg-loss" : "bg-gradient-to-r from-brand-700 to-accent-400 opacity-0 transition group-hover:opacity-100"}`} aria-hidden="true" />
      <p className="text-[13px] font-semibold text-ink-muted">{label}</p>
      <p className={`mt-2 text-[34px] leading-none font-extrabold tracking-tight tabular-nums ${alert && value > 0 ? "text-loss" : ""}`}>{value}</p>
    </Link>
  );
}

const ROUTINE_LABEL: Record<string, string> = {
  squad: "Teams entered in a competition without a squad",
  setup: "Competitions with unfinished setup",
};

const TASK_TONE = { high: "bad", medium: "warn", low: "muted" } as const;
const SHOW = 6;

export default async function AdminDashboard() {
  const d = await getDashboard();
  const now = serverNow();
  const c = d.counts;
  const routineMap = new Map<string, typeof d.warnings>();
  for (const w of d.warnings) if (w.severity !== "high") routineMap.set(w.kind, [...(routineMap.get(w.kind) ?? []), w]);
  const routine = [...routineMap.entries()];
  return (
    <>
      <PageTitle
        title="Dashboard"
        description="Today's operations at a glance. All times are campus time (WAT)."
        actions={
          <>
            <Link href="/admin/matchday" className={btn.primary}>
              Matchday Control
            </Link>
            <Link href="/admin/media/new" className={btn.secondary}>
              Create media post
            </Link>
            <Link href="/admin/matches/new" className={btn.secondary}>
              New fixture
            </Link>
            <Link href="/admin/assignments" className={btn.secondary}>
              Assign operators
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Live now" value={c.live} href="/admin/live" />
        <Stat label="Today" value={c.today} href="/admin/matches?when=today" />
        <Stat label="Upcoming" value={c.upcoming} href="/admin/matches?status=scheduled" />
        <Stat label="Completed" value={c.completed} href="/admin/matches?status=ft" />
        <Stat label="Active competitions" value={c.activeCompetitions} href="/admin/competitions" />
        <Stat label="Active teams" value={c.teams} href="/admin/teams" />
        <Stat label="Operators" value={c.operators} href="/admin/staff" />
        <Stat label="Upcoming, no operator" value={c.withoutOperator} href="/admin/matches?operator=no-primary&status=scheduled" alert />
      </div>

      <div className="mt-6 grid gap-6 2xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card
          className="2xl:order-2"
          title="To do"
          description="Everything that needs you, most urgent first. Tap an item to go straight to the fix."
          actions={
            <>
              <Link href="/admin/matches/attention" className={btn.ghost}>Match records<GoArrow /></Link>
              <Link href="/admin/matchday" className={btn.ghost}>Control centre<GoArrow /></Link>
            </>
          }
        >
          {d.tasks.length === 0 && routine.length === 0 ? (
            <Empty title="Nothing needs attention" />
          ) : (
            <div className="space-y-2">
              {d.tasks.map((g) => (
                <details key={g.key} open={g.severity === "high"} className={`group rounded-lg border ${g.severity === "high" ? "border-loss/30 bg-live-soft/30" : "border-line"}`}>
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 p-3 hover:bg-subtle [&::-webkit-details-marker]:hidden">
                    <Badge tone={TASK_TONE[g.severity]}>{g.items.length}</Badge>
                    <span className="min-w-0 flex-1 text-sm font-bold">{g.label}</span>
                    <span className="text-xs text-ink-faint transition-transform group-open:rotate-90" aria-hidden="true">
                      <GoArrow />
                    </span>
                  </summary>
                  <ul className="divide-y divide-line border-t border-line">
                    {g.items.slice(0, SHOW).map((w) => (
                      <li key={w.href + w.title}>
                        <Link href={w.href} className="block px-3 py-2.5 hover:bg-subtle">
                          <p className="text-sm font-semibold break-words">{w.title}</p>
                          <p className="text-xs text-ink-muted">{w.detail}</p>
                        </Link>
                      </li>
                    ))}
                    {g.items.length > SHOW && (
                      <li className="px-3 py-2 text-xs text-ink-muted">
                        +{g.items.length - SHOW} more.{" "}
                        <Link href={g.key === "news" ? "/admin/news" : g.key === "no-result" ? "/admin/matches/results" : g.key === "verify" ? "/admin/matches/scorers" : "/admin/matchday"} className="font-semibold text-brand-700 underline">
                          See all
                        </Link>
                      </li>
                    )}
                  </ul>
                </details>
              ))}
              {routine.map(([kind, list]) => (
                <details key={kind} className="group rounded-lg border border-line">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 p-3 hover:bg-subtle [&::-webkit-details-marker]:hidden">
                    <Badge tone="warn">{list.length}</Badge>
                    <span className="min-w-0 flex-1 text-sm font-bold">{ROUTINE_LABEL[kind] ?? kind}</span>
                    <span className="text-xs text-ink-faint transition-transform group-open:rotate-90" aria-hidden="true">
                      <GoArrow />
                    </span>
                  </summary>
                  <ul className="divide-y divide-line border-t border-line">
                    {list.map((w, i) => (
                      <li key={i}>
                        <Link href={w.href} className="block px-3 py-2 hover:bg-subtle">
                          <p className="text-sm font-semibold break-words">{w.title}</p>
                          <p className="text-xs text-ink-muted">{w.detail}</p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          )}
        </Card>
        <div className="min-w-0 space-y-6 2xl:order-1">
          <Card title="Live now" actions={<Link href="/admin/live" className={btn.ghost}>Live monitor<GoArrow /></Link>}>
            {d.live.length === 0 ? (
              <p className="flex items-center gap-2.5 rounded-xl bg-subtle/60 px-4 py-3 text-sm text-ink-muted">
                <span className="size-2 rounded-full bg-ink-faint" aria-hidden="true" />
                No matches are live. They appear here as soon as an operator kicks off.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {d.live.map((m) => (
                  <LiveMatchCard key={m.match.id} m={m} now={now} />
                ))}
              </div>
            )}
          </Card>
          <Card title="Match readiness" description="Next 7 days. Green: done. Tap a match to fix what is missing.">
            {d.readiness.length === 0 ? (
              <Empty title="No matches in the next 7 days" />
            ) : (
              <ul className="divide-y divide-line">
                {d.readiness.map((r) => {
                  const checks: [string, boolean][] = [
                    ["Operator", r.operator],
                    ["Home line-up", r.homeLineup],
                    ["Away line-up", r.awayLineup],
                    ["Venue", r.venue],
                    ["Officials", r.officials],
                  ];
                  const done = checks.filter(([, ok]) => ok).length;
                  return (
                    <li key={r.id}>
                      <Link href={`/admin/matchday?m=${r.id}`} className="block py-2.5 hover:bg-subtle">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="min-w-0 truncate text-sm font-bold">{r.label}</p>
                          <span className={`shrink-0 text-xs font-bold tabular-nums ${done === checks.length ? "text-win" : "text-ink-muted"}`}>
                            {done}/{checks.length} ready
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted">
                          {r.competition} · {formatWatDateTime(r.scheduledAt)}
                        </p>
                        <ul className="mt-1.5 flex flex-wrap gap-1" aria-label="Checklist">
                          {checks.map(([label, ok]) => (
                            <li key={label}>
                              <Badge tone={ok ? "ok" : "muted"}>
                                {ok ? "✓" : "✗"} {label}
                              </Badge>
                            </li>
                          ))}
                        </ul>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card title="Today's fixtures" actions={<Link href="/admin/matches?when=today" className={btn.ghost}>All fixtures<GoArrow /></Link>}>
            {d.todayMatches.length === 0 ? <Empty title="No fixtures today" /> : <MatchTable rows={d.todayMatches} />}
          </Card>
        </div>
      </div>
    </>
  );
}
