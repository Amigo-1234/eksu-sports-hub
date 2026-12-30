import type { Metadata } from "next";
import Link from "next/link";
import { OperatorCell } from "@/components/admin/MatchTable";
import { LiveMatchCard } from "@/components/admin/LiveMatchCard";
import type { NavIconName } from "@/components/admin/nav";
import { NavIcon } from "@/components/admin/NavIcon";
import { btn, Card, Empty, PageTitle, StatusBadge, TableWrap, td, th } from "@/components/admin/ui";
import { recentActivity } from "@/lib/admin/data/audit";
import { getDashboard, type Readiness } from "@/lib/admin/data/dashboard";
import { formatWatDateTime, serverNow } from "@/lib/admin/time";
import type { MatchRow } from "@/lib/admin/types";
import { dateKey, formatTime } from "@/lib/format";

export const metadata: Metadata = { title: "Dashboard" };

const ROUTINE_LABEL: Record<string, string> = { squad: "Teams entered in a competition without a squad", setup: "Competitions with unfinished setup" };
/** Where the whole of a list is worked through. */
const ALL: Record<string, string> = {
  "no-result": "/admin/matches/results", verify: "/admin/matches/scorers", operator: "/admin/assignments", soon: "/admin/matchday", lineup: "/admin/matchday", venue: "/admin/matches/attention",
  report: "/admin/matches/attention", media: "/admin/media", news: "/admin/news?status=draft", squad: "/admin/squads", setup: "/admin/competitions",
};
const SHOW = 5;
const DOT = { high: "bg-live", medium: "bg-accent-500", low: "bg-line-strong" } as const;
const URGENCY = { high: "Urgent", medium: "Soon", low: "When you can" } as const;

const QUICK: { href: string; label: string; icon: NavIconName }[] = [
  { href: "/admin/matchday", label: "Prepare a match", icon: "check" },
  { href: "/admin/matches/results", label: "Enter missing results", icon: "clipboard" },
  { href: "/admin/players/new", label: "Add a player", icon: "shirt" },
  { href: "/admin/squads", label: "Edit a squad", icon: "squad" },
  { href: "/admin/news/new", label: "Write a story", icon: "news" },
];

function Figure({ label, value, href, alert }: { label: string; value: number; href: string; alert?: boolean }) {
  return (
    <Link href={href} className="group flex flex-col bg-surface px-4 py-2.5 hover:bg-subtle">
      <span className="text-[13px] text-ink-muted group-hover:text-ink">{label}</span>
      <span className={`text-2xl leading-8 font-bold tabular-nums ${alert && value > 0 ? "text-loss" : ""}`}>{value.toLocaleString("en")}</span>
    </Link>
  );
}

const missing = (r: Readiness) => [!r.operator && "operator", !r.homeLineup && "home line-up", !r.awayLineup && "away line-up", !r.venue && "venue", !r.officials && "officials"].filter(Boolean) as string[];

export default async function AdminDashboard() {
  const [d, activity] = await Promise.all([getDashboard(), recentActivity()]);
  const now = serverNow();
  const today = dateKey(now);
  const ready = new Map(d.readiness.map((r) => [r.id, r]));
  const rows: MatchRow[] = [...d.todayMatches, ...d.nextMatches.filter((m) => !d.todayMatches.some((t) => t.id === m.id))].slice(0, Math.max(8, d.todayMatches.length));
  const attention = d.tasks.filter((t) => t.severity === "high" || t.key === "verify").reduce((n, t) => n + t.items.length, 0);

  const routine = new Map<string, typeof d.warnings>();
  for (const w of d.warnings) routine.set(w.kind, [...(routine.get(w.kind) ?? []), w]);
  const groups = [
    ...d.tasks,
    ...[...routine].map(([kind, items]) => ({ key: kind, label: ROUTINE_LABEL[kind] ?? kind, severity: "low" as const, items: items.map((w) => ({ title: w.title, detail: w.detail, href: w.href })) })),
  ].sort((a, b) => ["high", "medium", "low"].indexOf(a.severity) - ["high", "medium", "low"].indexOf(b.severity));

  const operations = (
    <Card key="operations" id="operations" title={d.todayMatches.length ? "Today and next" : "No matches today. Next up"} actions={<Link href="/admin/matches" className={btn.ghost}>All fixtures</Link>}>
      {rows.length === 0 ? (
        <Empty title="No matches in the next 7 days" action={<Link href="/admin/matches/new" className={btn.secondary}>Add a fixture</Link>} />
      ) : (
        <TableWrap label="Today's and upcoming matches">
          <table className="w-full min-w-[42rem]">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>Kick-off</th>
                <th className={th}>Match</th>
                <th className={th}>Status</th>
                <th className={th}>Operator</th>
                <th className={th}>Still missing</th>
                <th className={th}>
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((m) => {
                const r = ready.get(m.id);
                const gaps = r ? missing(r) : [];
                const isToday = dateKey(Date.parse(m.scheduled_at)) === today;
                const past = m.status === "SCHEDULED" && Date.parse(m.scheduled_at) < now - 3 * 3600_000;
                return (
                  <tr key={m.id} className="hover:bg-subtle">
                    <td className={`${td} whitespace-nowrap tabular-nums`}>{isToday ? <b className="font-semibold">Today {formatTime(m.scheduled_at)}</b> : formatWatDateTime(m.scheduled_at)}</td>
                    <td className={td}>
                      <Link href={`/admin/matches/${m.id}`} className="font-semibold text-brand-fg hover:underline">
                        {m.home.short_name} {m.status === "SCHEDULED" || m.status === "POSTPONED" || m.status === "CANCELLED" ? "v" : `${m.home_score}–${m.away_score}`} {m.away.short_name}
                      </Link>
                      <span className="block text-xs text-ink-muted">{m.competition.short_name}</span>
                    </td>
                    <td className={td}>
                      <StatusBadge status={m.status} />
                    </td>
                    <td className={`${td} max-w-40`}>
                      <OperatorCell m={m} />
                    </td>
                    <td className={`${td} max-w-56 text-[13px] text-ink-muted`}>{m.status !== "SCHEDULED" ? "" : past ? "result" : !r ? "" : gaps.length ? gaps.join(", ") : <span className="font-semibold text-win">Ready</span>}</td>
                    <td className={`${td} text-right`}>
                      <Link href={past ? `/admin/matches/${m.id}#result` : `/admin/matchday?m=${m.id}`} className={btn.small}>
                        {past ? "Enter result" : m.status === "SCHEDULED" ? "Prepare" : m.status === "FT" ? "Wrap up" : "Open"}
                        <span className="sr-only">
                          {" "}
                          {m.home.short_name} v {m.away.short_name}
                        </span>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      )}
    </Card>
  );

  const todo = (
    <Card key="attention" id="attention" title="Needs my attention" actions={<Link href="/admin/matches/attention" className={btn.ghost}>Review match records</Link>}>
      {groups.length === 0 ? (
        <Empty title="Nothing needs attention" />
      ) : (
        <div className="-my-3.5 divide-y divide-line">
          {groups.map((g, i) => (
            <details key={g.key} open={i === 0} className="group">
              <summary className="-mx-4 flex min-h-11 cursor-pointer list-none items-center gap-2.5 px-4 py-2 hover:bg-subtle lg:min-h-10 [&::-webkit-details-marker]:hidden">
                <span className={`size-2 shrink-0 rounded-full ${DOT[g.severity]}`} aria-hidden="true" />
                <span className="min-w-0 flex-1 text-sm font-medium">{g.label}</span>
                <span className="text-xs text-ink-muted max-sm:sr-only">{URGENCY[g.severity]}</span>
                <span className="min-w-7 text-right text-sm font-semibold tabular-nums">{g.items.length}</span>
                <NavIcon name="chevron" size={14} className="text-ink-faint transition-transform group-open:rotate-90 motion-reduce:transition-none" />
              </summary>
              <ul className="pb-2 pl-4.5">
                {g.items.slice(0, SHOW).map((w) => (
                  <li key={w.href + w.title}>
                    <Link href={w.href} className="flex min-h-11 flex-wrap items-baseline gap-x-3 rounded-md px-2 py-1.5 hover:bg-subtle lg:min-h-0">
                      <span className="text-sm font-medium break-words text-brand-fg">{w.title}</span>
                      {g.key !== "no-result" && <span className="text-[13px] text-ink-muted">{w.detail}</span>}
                    </Link>
                  </li>
                ))}
                {ALL[g.key] && (g.items.length > SHOW || g.key === "no-result" || g.key === "verify") && (
                  <li className="px-2 pt-1">
                    <Link href={ALL[g.key]} className="text-[13px] font-semibold text-brand-fg underline">
                      {g.key === "no-result" ? "Enter them all on one page" : g.key === "verify" ? "Name them all on one page" : `See all ${g.items.length}`}
                    </Link>
                  </li>
                )}
              </ul>
            </details>
          ))}
        </div>
      )}
    </Card>
  );

  return (
    <>
      <PageTitle title="Dashboard" description={`${new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" }).format(now)}. Times are campus time (WAT).`} />

      <div className="mb-4 grid grid-cols-2 gap-px overflow-hidden sm:grid-cols-4 rounded-card border border-line bg-line">
        <Figure label="Matches today" value={d.counts.today} href="/admin/matches?view=today" />
        <Figure label="Live now" value={d.counts.live} href="/admin/live" />
        <Figure label="Upcoming" value={d.counts.upcoming} href="/admin/matches" />
        <Figure label="Records to fix" value={attention} href="/admin/matches/attention" alert />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          {d.live.length > 0 && (
            <Card title="Live now" actions={<Link href="/admin/live" className={btn.ghost}>Live Monitor</Link>}>
              <div className="grid gap-3 sm:grid-cols-2">
                {d.live.map((m) => (
                  <LiveMatchCard key={m.match.id} m={m} now={now} />
                ))}
              </div>
            </Card>
          )}
          {d.todayMatches.length ? [operations, todo] : [todo, operations]}
        </div>
        <div className="grid min-w-0 content-start gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <Card title="Quick actions">
            <ul className="-mx-2 -my-1.5">
              {QUICK.map((q) => (
                <li key={q.href}>
                  <Link href={q.href} className="flex min-h-11 items-center gap-2.5 rounded-md px-2 text-sm font-medium hover:bg-subtle lg:min-h-9">
                    <NavIcon name={q.icon} size={16} className="text-brand-fg" />
                    {q.label}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Recent changes" actions={<Link href="/admin/audit" className={btn.ghost}>Audit log</Link>}>
            {activity.length === 0 ? (
              <p className="text-[13px] text-ink-muted">No recent changes to show.</p>
            ) : (
              <ol className="space-y-2.5">
                {activity.map((a) => (
                  <li key={a.id} className="text-[13px] leading-snug">
                    {a.href ? (
                      <Link href={a.href} className="font-medium text-brand-fg hover:underline">
                        {a.text}
                      </Link>
                    ) : (
                      <span className="font-medium">{a.text}</span>
                    )}
                    {a.times > 1 && <span className="text-ink-muted"> ({a.times} times)</span>}
                    {a.about && <span className="block break-words">{a.about}</span>}
                    <span className="block text-xs text-ink-muted">
                      {a.actor ?? "System"}, {formatWatDateTime(a.at)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
