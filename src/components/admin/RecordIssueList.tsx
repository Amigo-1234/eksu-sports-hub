import Link from "next/link";
import type { reviewRecords } from "@/lib/admin/record-issues";
import { ISSUE_KINDS } from "@/lib/admin/record-issues";
import { formatWatDateTime } from "@/lib/admin/time";
import { Badge, btn } from "./ui";

const TONE = { high: "bad", medium: "warn", low: "neutral" } as const;

export function RecordIssueList({ rows }: { rows: ReturnType<typeof reviewRecords>["rows"] }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map(({ match: m, issues }) => (
        <li key={m.id} className="py-4 first:pt-0 last:pb-0">
          <Link href={`/admin/matches/${m.id}`} className="font-bold break-words hover:underline">
            {m.status === "FT" ? `${m.home} ${m.score.home}–${m.score.away} ${m.away}` : m.label}
          </Link>
          <p className="text-xs text-ink-muted">
            {m.competition}
            {m.round ? ` · ${m.round}` : ""} · {formatWatDateTime(m.at)}
          </p>
          <ul className="mt-2 space-y-2">
            {issues.map((i) => (
              <li key={i.kind + i.text} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                <Badge tone={TONE[ISSUE_KINDS[i.kind].severity]}>{ISSUE_KINDS[i.kind].label}</Badge>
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
