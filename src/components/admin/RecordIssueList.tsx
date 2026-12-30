import Link from "next/link";
import { completion, ISSUE_KINDS, type RecordMatch, type reviewRecords } from "@/lib/admin/record-issues";
import { formatWatDateTime } from "@/lib/admin/time";
import { Badge, btn } from "./ui";

const TONE = { high: "bad", medium: "warn", low: "neutral" } as const;

/** "4 of 5 complete", with what is missing. Known gaps are named but not counted against the match. */
export function RecordCompletion({ match, now }: { match: RecordMatch; now: number }) {
  const c = completion(match, now);
  if (!c) return null;
  const missing = c.fields.filter((f) => f.state === "missing").map((f) => f.label.toLowerCase());
  const gaps = c.fields.filter((f) => f.state === "gap").map((f) => f.label.toLowerCase());
  return (
    <div className="mt-2 max-w-md">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-subtle ring-1 ring-line">
          <span className={`block h-full ${missing.length ? "bg-warn" : "bg-win"}`} style={{ width: `${c.total ? (c.done / c.total) * 100 : 100}%` }} />
        </span>
        <span className="text-xs font-bold tabular-nums">
          {c.done} of {c.total} complete
        </span>
      </div>
      {(missing.length > 0 || gaps.length > 0) && (
        <p className="mt-1 text-xs text-ink-muted">
          {[missing.length ? `Missing: ${missing.join(", ")}` : "", gaps.length ? `Not reported: ${gaps.join(", ")}` : ""].filter(Boolean).join(". ")}
        </p>
      )}
    </div>
  );
}

export function RecordIssueList({ rows, now, heading = true }: { rows: ReturnType<typeof reviewRecords>["rows"]; now: number; heading?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map(({ match: m, issues }) => (
        <li key={m.id} className="py-4 first:pt-0 last:pb-0">
          {heading && (
            <>
              <Link href={`/admin/matches/${m.id}`} className="font-bold break-words hover:underline">
                {m.status === "FT" ? `${m.home} ${m.score.home}–${m.score.away} ${m.away}` : m.label}
              </Link>
              <p className="text-xs text-ink-muted">
                {m.competition}
                {m.round ? ` · ${m.round}` : ""} · {formatWatDateTime(m.at)}
              </p>
            </>
          )}
          <RecordCompletion match={m} now={now} />
          <ul className="mt-2 space-y-2">
            {issues.map((i) => (
              <li key={i.kind + i.text} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                <Badge tone={TONE[i.severity]}>{ISSUE_KINDS[i.kind]}</Badge>
                <span className="min-w-0 flex-1 basis-52 break-words">{i.text}</span>
                <Link href={i.href} className={btn.small}>
                  {i.action}
                </Link>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
