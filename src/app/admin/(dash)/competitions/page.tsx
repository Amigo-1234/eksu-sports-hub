import { GoArrow } from "@/components/ui/GoArrow";
import type { Metadata } from "next";
import Link from "next/link";
import { FORMAT_LABEL } from "@/components/admin/CompetitionFields";
import { Badge, btn, Card, Empty, PageTitle, TableWrap, td, th } from "@/components/admin/ui";
import { listCompetitions } from "@/lib/admin/data/competitions";
import { isFriendly } from "@/lib/competition-groups";

export const metadata: Metadata = { title: "Competitions" };

const STATUS_TONE = { DRAFT: "warn", ACTIVE: "ok", ARCHIVED: "muted" } as const;

type Row = Awaited<ReturnType<typeof listCompetitions>>[number];
const TEST = /\btest\b|not an official|\bdemo\b|removed duplicates/i;

export default async function CompetitionsPage() {
  const list = await listCompetitions();
  const groups = { main: [] as Row[], friendlies: [] as Row[], drafts: [] as Row[], archived: [] as Row[] };
  for (const c of list) {
    if (c.status === "ARCHIVED") groups.archived.push(c);
    else if (c.status === "DRAFT" || TEST.test(`${c.name} ${c.short_name}`)) groups.drafts.push(c);
    else if (isFriendly({ name: c.name, shortName: c.short_name, matches: c.match_count })) groups.friendlies.push(c);
    else groups.main.push(c);
  }
  return (
    <>
      <PageTitle
        title="Competitions"
        description="Draft competitions are hidden from match-day warnings until activated. Competitions are archived, never deleted."
        actions={
          <Link href="/admin/competitions/new" className={btn.primary}>
            New competition
          </Link>
        }
      />
      {list.length === 0 ? (
        <Card>
          <Empty title="No competitions yet" action={<Link href="/admin/competitions/new" className={btn.primary}>Create competition</Link>} />
        </Card>
      ) : (
        <div className="space-y-4">
          <Card title={`Leagues & cups · ${groups.main.length}`} description="Active competitions fans follow.">
            {groups.main.length === 0 ? <Empty title="No active leagues or cups" /> : <CompTable rows={groups.main} />}
          </Card>
          <Folded title="Friendlies & one-off matches" note="Active" rows={groups.friendlies} />
          <Folded title="Drafts & tests" note="Not shown to fans as official" rows={groups.drafts} />
          <Folded title="Archived" rows={groups.archived} />
        </div>
      )}
    </>
  );
}

function Folded({ title, note, rows }: { title: string; note?: string; rows: Row[] }) {
  if (rows.length === 0) return null;
  return (
    <details className="group rounded-card border border-line bg-surface shadow-card">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-subtle [&::-webkit-details-marker]:hidden">
        <span className="font-display text-base font-bold">{title}</span>
        <Badge tone="muted">{rows.length}</Badge>
        {note && <span className="text-xs text-ink-muted">{note}</span>}
        <span className="ml-auto text-ink-faint transition-transform group-open:rotate-90" aria-hidden="true">
          <GoArrow />
        </span>
      </summary>
      <div className="border-t border-line px-4 pb-3">
        <CompTable rows={rows} />
      </div>
    </details>
  );
}

function CompTable({ rows }: { rows: Row[] }) {
  return (
    <TableWrap label="Competitions">
      <table className="w-full min-w-[40rem]">
        <thead>
          <tr className="border-b border-line">
            <th className={th}>Competition</th>
            <th className={th}>Season</th>
            <th className={th}>Format</th>
            <th className={th}>Status</th>
            <th className={`${th} text-right`}>Teams</th>
            <th className={`${th} text-right`}>Fixtures</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((c) => (
            <tr key={c.id} className="hover:bg-subtle">
              <td className={td}>
                <Link href={`/admin/competitions/${c.id}`} className="font-bold text-brand-fg hover:underline">
                  {c.name}
                </Link>
                <span className="block text-xs text-ink-muted">
                  {c.short_name} · {c.sport.name} · {c.category.toLowerCase()}
                </span>
              </td>
              <td className={td}>{c.season.name}</td>
              <td className={td}>{FORMAT_LABEL[c.format]}</td>
              <td className={td}>
                <Badge tone={STATUS_TONE[c.status]}>{c.status.charAt(0) + c.status.slice(1).toLowerCase()}</Badge>
              </td>
              <td className={`${td} text-right tabular-nums`}>{c.entry_count}</td>
              <td className={`${td} text-right tabular-nums`}>{c.match_count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}
