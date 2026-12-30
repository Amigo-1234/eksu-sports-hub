import type { Metadata } from "next";
import Link from "next/link";
import { RecordIssueList } from "@/components/admin/RecordIssueList";
import { btn, Card, Empty, Field, PageTitle, selectCls } from "@/components/admin/ui";
import { listCompetitionOptions } from "@/lib/admin/data/competitions";
import { listRecordMatches } from "@/lib/admin/data/records";
import { listTeamRefs } from "@/lib/admin/data/teams";
import { ISSUE_KINDS, reviewRecords, SEVERITIES, type IssueKind, type Severity } from "@/lib/admin/record-issues";
import { serverNow } from "@/lib/admin/time";

export const metadata: Metadata = { title: "Match records needing attention" };

const PERIODS = { "7": "Last 7 days", "30": "Last 30 days", "365": "Last 12 months" } as const;
const UUID = /^[0-9a-f-]{36}$/i;
const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);
const uuid = (v: string | undefined) => (v && UUID.test(v) ? v : undefined);

/** The weekly review, built when it is opened: no background job. */
export default async function AttentionPage({ searchParams }: PageProps<"/admin/matches/attention">) {
  const sp = await searchParams;
  const period = one(sp.period);
  const days = period && period in PERIODS ? period : "7";
  const competition = uuid(one(sp.competition));
  const team = uuid(one(sp.team));
  const wanted = one(sp.kind);
  const kind = wanted && Object.hasOwn(ISSUE_KINDS, wanted) ? (wanted as IssueKind) : undefined;
  const level = one(sp.severity);
  const severity = level && Object.hasOwn(SEVERITIES, level) ? (level as Severity) : undefined;
  const now = serverNow();
  const [{ matches, truncated }, competitions, teams] = await Promise.all([listRecordMatches({ days: Number(days), competition, team }), listCompetitionOptions(), listTeamRefs()]);
  const { counts, severities, rows } = reviewRecords(matches, now, { kind, severity });
  const link = (k: IssueKind | undefined, s: Severity | undefined) => `/admin/matches/attention?${new URLSearchParams({ period: days, ...(competition ? { competition } : {}), ...(team ? { team } : {}), ...(k ? { kind: k } : {}), ...(s ? { severity: s } : {}) })}`;
  const chip = (on: boolean) => (on ? `${btn.small} border-brand-700! bg-brand-700! text-white!` : btn.small);

  return (
    <>
      <PageTitle title="Match records needing attention" back={{ href: "/admin/matches", label: "Fixtures" }} description="Gaps in the official record, newest first, then fixtures in the next 14 days. Nothing is corrected automatically."
        actions={
          <>
            <Link href="/admin/matches/results" className={btn.secondary}>
              Enter missing results
            </Link>
            <Link href="/admin/matches/scorers" className={btn.secondary}>
              Name missing scorers
            </Link>
          </>
        }
      />
      <Card className="mb-6">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {kind && <input type="hidden" name="kind" value={kind} />}
          {severity && <input type="hidden" name="severity" value={severity} />}
          <Field label="Period">
            <select name="period" defaultValue={days} className={selectCls}>
              {Object.entries(PERIODS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Competition">
            <select name="competition" defaultValue={competition ?? ""} className={selectCls}>
              <option value="">All</option>
              {competitions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Team">
            <select name="team" defaultValue={team ?? ""} className={selectCls}>
              <option value="">All</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-end">
            <button className={btn.primary}>Show</button>
          </div>
        </form>
        <nav aria-label="How serious" className="mt-4 flex flex-wrap gap-2">
          <Link href={link(kind, undefined)} aria-current={severity ? undefined : "page"} className={chip(!severity)}>
            Everything
          </Link>
          {(Object.keys(SEVERITIES) as Severity[]).map((s) => (
            <Link key={s} href={link(kind, s)} aria-current={severity === s ? "page" : undefined} className={chip(severity === s)}>
              {SEVERITIES[s].label} · {severities[s]}
            </Link>
          ))}
        </nav>
        {severity && <p className="mt-1.5 text-xs text-ink-muted">{SEVERITIES[severity].hint}.</p>}
        <nav aria-label="Kind of problem" className="mt-3 flex flex-wrap gap-2">
          <Link href={link(undefined, severity)} aria-current={kind ? undefined : "page"} className={chip(!kind)}>
            All kinds
          </Link>
          {(Object.keys(ISSUE_KINDS) as IssueKind[])
            .filter((k) => counts[k] || k === kind)
            .map((k) => (
              <Link key={k} href={link(k, severity)} aria-current={kind === k ? "page" : undefined} className={chip(kind === k)}>
                {ISSUE_KINDS[k]} · {counts[k]}
              </Link>
            ))}
        </nav>
      </Card>
      <Card
        title={`${rows.length} match${rows.length === 1 ? "" : "es"}`}
        description={`${matches.length} checked.${truncated ? " Only the newest 400 were checked: choose a competition or a shorter period." : ""}`}
      >
        {rows.length === 0 ? <Empty title="Nothing needs attention" /> : <RecordIssueList rows={rows} now={now} />}
      </Card>
    </>
  );
}
