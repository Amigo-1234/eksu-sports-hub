import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { AssignForm } from "@/components/admin/AssignForm";
import { AutoRefresh } from "@/components/admin/AutoRefresh";
import { Badge, btn, Card, Empty, inputCls, PageTitle, StatusBadge } from "@/components/admin/ui";
import { GoArrow } from "@/components/ui/GoArrow";
import { createMatchDraft } from "@/lib/admin/actions/news";
import { getMatchdayDetail, listPickerMatches, type PickerRow } from "@/lib/admin/data/matchday";
import { listAssignableOperators } from "@/lib/admin/data/staff";
import { matchdaySteps, matchesQuery, progress, type Step } from "@/lib/admin/matchday";
import { formatWatDateTime, serverNow } from "@/lib/admin/time";
import { dateKey } from "@/lib/format";

export const metadata: Metadata = { title: "Matchday Control" };

const LIVE = new Set(["1H", "HT", "2H"]);

const STATE_UI: Record<Step["state"], { icon: string; cls: string; label: string }> = {
  done: { icon: "✓", cls: "bg-win text-white", label: "Done" },
  todo: { icon: "!", cls: "bg-loss text-white", label: "To do" },
  warn: { icon: "•", cls: "bg-warn text-white", label: "Check" },
  na: { icon: "–", cls: "bg-subtle text-ink-faint ring-1 ring-line", label: "Optional / not needed" },
};

function groupRows(rows: PickerRow[], now: number) {
  const today = dateKey(now);
  const g = { live: [] as PickerRow[], today: [] as PickerRow[], upcoming: [] as PickerRow[], recent: [] as PickerRow[] };
  for (const r of rows) {
    if (LIVE.has(r.row.status)) g.live.push(r);
    else if (dateKey(Date.parse(r.row.scheduled_at)) === today) g.today.push(r);
    else if (Date.parse(r.row.scheduled_at) > now) g.upcoming.push(r);
    else g.recent.push(r);
  }
  g.recent.reverse();
  return g;
}

function PickerList({ title, rows, selected, q }: { title: string; rows: PickerRow[]; selected: string | null; q: string }) {
  if (rows.length === 0) return null;
  return (
    <section>
      <h3 className="mb-1.5 text-xs font-extrabold tracking-wide text-ink-muted uppercase">
        {title} <span className="tabular-nums">({rows.length})</span>
      </h3>
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
        {rows.map(({ row, ready }) => {
          const active = row.id === selected;
          const score = row.status === "SCHEDULED" ? null : `${row.home_score}–${row.away_score}`;
          return (
            <li key={row.id}>
              <Link
                href={`/admin/matchday?m=${row.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                aria-current={active ? "true" : undefined}
                className={`block px-3 py-2.5 ${active ? "bg-brand-50" : "hover:bg-subtle"}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="min-w-0 truncate text-sm font-bold">
                    {row.home.short_name} {score ?? "v"} {row.away.short_name}
                  </p>
                  {ready ? (
                    <span className={`shrink-0 text-xs font-bold tabular-nums ${ready.done === ready.total ? "text-win" : "text-loss"}`}>
                      {ready.done}/{ready.total} ready
                    </span>
                  ) : (
                    <StatusBadge status={row.status} />
                  )}
                </div>
                <p className="truncate text-xs text-ink-muted">
                  {row.competition.short_name} · {formatWatDateTime(row.scheduled_at)}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * One place to run a match: pick it, see what is missing, fix each item
 * (operator inline, everything else one tap away on the existing editors),
 * then verify the result and start the report. Reuses the existing actions
 * and RPCs; adds no background polling except a 30 s refresh while live.
 */
export default async function MatchdayPage({ searchParams }: PageProps<"/admin/matchday">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 60) : "";
  const rawM = typeof sp.m === "string" ? sp.m : "";
  const now = serverNow();
  const all = await listPickerMatches();
  const filtered = q ? all.filter((r) => matchesQuery(q, `${r.row.home.name} ${r.row.home.short_name} ${r.row.away.name} ${r.row.away.short_name} ${r.row.competition.name} ${r.row.round_label ?? ""}`)) : all;
  const groups = groupRows(filtered, now);
  // Default selection: a live match, else the next one to prepare.
  const fallback = groups.live[0] ?? groups.today.find((r) => r.row.status === "SCHEDULED") ?? groups.upcoming[0] ?? groups.today[0];
  const selectedId = /^[0-9a-f-]{36}$/i.test(rawM) ? rawM : (fallback?.row.id ?? null);
  const [sel, operators] = await Promise.all([selectedId ? getMatchdayDetail(selectedId) : null, listAssignableOperators()]);

  const steps = sel ? matchdaySteps(sel.facts, now) : [];
  const prog = progress(steps);
  const status = sel?.facts.status;
  const primary = sel?.detail.assignments.find((a) => a.active && a.role === "PRIMARY");
  const backup = sel?.detail.assignments.find((a) => a.active && a.role === "BACKUP");

  return (
    <>
      <PageTitle
        title="Matchday Control"
        description="Pick a match, then work down the checklist. Every item links to the exact place to fix it. Times are WAT."
        actions={
          <>
            <Link href="/admin/matches/new" className={btn.primary}>
              New fixture
            </Link>
            {status && LIVE.has(status) && <AutoRefresh seconds={30} />}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="order-2 min-w-0 space-y-4 lg:order-1">
          <form action="/admin/matchday" className="flex gap-2" role="search">
            <label htmlFor="md-q" className="sr-only">
              Search matches
            </label>
            <input id="md-q" name="q" defaultValue={q} placeholder="Search team or competition" className={`${inputCls} text-[16px] sm:text-sm`} />
            <button className={btn.secondary}>Search</button>
          </form>
          {q && (
            <p className="text-xs text-ink-muted">
              {filtered.length} match{filtered.length === 1 ? "" : "es"} for “{q}”.{" "}
              <Link href="/admin/matchday" className="font-semibold text-brand-700 underline">
                Clear
              </Link>
            </p>
          )}
          {filtered.length === 0 ? (
            <Empty title="No matches from 2 days ago to 7 days ahead" action={<Link href="/admin/matches" className={btn.secondary}>All fixtures</Link>} />
          ) : (
            <>
              <PickerList title="Live now" rows={groups.live} selected={selectedId} q={q} />
              <PickerList title="Today" rows={groups.today} selected={selectedId} q={q} />
              <PickerList title="Next 7 days" rows={groups.upcoming} selected={selectedId} q={q} />
              <PickerList title="Last 2 days" rows={groups.recent} selected={selectedId} q={q} />
            </>
          )}
        </div>

        <div className="order-1 min-w-0 space-y-6 lg:order-2">
          {!sel ? (
            <Card>
              <Empty title={selectedId ? "Match not found" : "Choose a match"}>Pick a match from the list, or create a fixture.</Empty>
            </Card>
          ) : (
            <>
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge status={sel.row.status} />
                  <span className="text-xs font-bold text-ink-muted tabular-nums">
                    {prog.done}/{prog.total} steps done
                  </span>
                </div>
                <h2 className="mt-3 font-display text-2xl leading-tight font-extrabold break-words uppercase">
                  {sel.row.home.name} {sel.row.status === "SCHEDULED" ? "v" : `${sel.detail.state.match.home_score}–${sel.detail.state.match.away_score}`} {sel.row.away.name}
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  {sel.row.competition.name}
                  {sel.row.round_label ? ` · ${sel.row.round_label}` : ""} · {formatWatDateTime(sel.row.scheduled_at)} · {sel.row.venue?.short_name ?? "Venue TBC"}
                </p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-subtle" aria-hidden="true">
                  <div className="h-full rounded-full bg-win transition-all" style={{ width: `${prog.total ? Math.round((prog.done / prog.total) * 100) : 0}%` }} />
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href={`/admin/matches/${sel.row.id}`} className={btn.small}>
                    Full match page
                  </Link>
                  <Link href={`/matches/${sel.row.id}`} className={btn.small}>
                    Public page ↗
                  </Link>
                  <Link href={`/admin/matches/new?from=${sel.row.id}`} className={btn.small}>
                    Duplicate fixture
                  </Link>
                </div>
              </Card>

              <Card title="Checklist">
                <ol className="space-y-2">
                  {steps.map((s) => {
                    const ui = STATE_UI[s.state];
                    return (
                      <li key={s.key}>
                        <Link href={s.href} className="flex min-h-14 items-start gap-3 rounded-xl border border-line p-3 hover:border-brand-300 hover:bg-subtle">
                          <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-extrabold ${ui.cls}`} aria-label={ui.label}>
                            {ui.icon}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold">{s.title}</span>
                            <span className="block text-xs break-words text-ink-muted">{s.detail}</span>
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-1 self-center text-xs font-bold text-brand-700">
                            {s.cta}
                            <GoArrow />
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              </Card>

              {(status === "SCHEDULED" || (status && LIVE.has(status))) && (
                <Card title="Operator" id="operators" description="The primary operator runs the live console. A backup can take over if needed.">
                  <p className="mb-3 text-sm">
                    Primary: {primary ? <span className="font-semibold">{primary.display_name}</span> : <Badge tone="bad">Not assigned</Badge>}
                    {backup && (
                      <>
                        {" "}
                        · Backup: <span className="font-semibold">{backup.display_name}</span>
                      </>
                    )}
                  </p>
                  {operators.length === 0 ? (
                    <p className="text-sm text-ink-muted">
                      No active operators.{" "}
                      <Link href="/admin/staff" className="font-semibold text-brand-700 underline">
                        Invite staff
                      </Link>{" "}
                      first.
                    </p>
                  ) : (
                    <AssignForm matchId={sel.row.id} operators={operators} primary={primary?.user_id} backup={backup?.user_id} />
                  )}
                </Card>
              )}

              {(status === "SCHEDULED" || status === "FT") && (
                <Card title="Line-ups" description={status === "SCHEDULED" ? "Open a team to build its line-up. “Use last line-up” copies the team's previous match." : "Locked after kick-off; corrections are audited."}>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(["home", "away"] as const).map((side) => {
                      const t = sel.facts[side];
                      return (
                        <Link key={side} href={`/admin/matches/${sel.row.id}/lineup/${side}`} className="flex items-center justify-between gap-2 rounded-xl border border-line p-3 hover:bg-subtle">
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-bold">{t.name}</span>
                            <span className="block text-xs text-ink-muted">
                              {t.lineup === "CONFIRMED" ? "Confirmed" : t.lineup === "DRAFT" ? "Draft (not public)" : "Not started"}
                              {t.provisional > 0 ? ` · ${t.provisional} provisional` : ""}
                            </span>
                          </span>
                          <Badge tone={t.lineup === "CONFIRMED" ? "ok" : t.lineup === "DRAFT" ? "warn" : "bad"}>{t.lineup === "CONFIRMED" ? "✓" : t.lineup === "DRAFT" ? "Draft" : "Missing"}</Badge>
                        </Link>
                      );
                    })}
                  </div>
                </Card>
              )}

              {status === "FT" && (
                <Card title="Match report" id="report" description="Built from the official record (score, scorers, cards). Saved as a draft for you to check, add photos and publish.">
                  {sel.facts.report ? (
                    <Link href={sel.facts.report.href} className={btn.secondary}>
                      {sel.facts.report.published ? "View published report" : "Open report draft"}
                      <GoArrow />
                    </Link>
                  ) : (
                    <ActionForm action={createMatchDraft}>
                      <input type="hidden" name="match_id" value={sel.row.id} />
                      <input type="hidden" name="kind" value="report" />
                      <Submit className={btn.primary} pendingLabel="Building draft…">
                        Create match report draft
                      </Submit>
                    </ActionForm>
                  )}
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
