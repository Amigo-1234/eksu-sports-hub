import type { Metadata } from "next";
import Link from "next/link";
import { JsonDiff } from "@/components/admin/JsonDiff";
import { btn, Card, Empty, inputCls, PageTitle } from "@/components/admin/ui";
import { auditFacets, listAudit } from "@/lib/admin/data/audit";
import { listStaff } from "@/lib/admin/data/staff";
import { formatWatDateTime } from "@/lib/admin/time";
import type { AuditFilters } from "@/lib/admin/types";
import { FilterForm } from "@/components/admin/FilterForm";
import { ActiveFilters, FilterSelect, withQuery } from "@/components/admin/ListTools";
import { actionLabel, actionWords, recordHref, thingLabel } from "@/lib/admin/audit-words";

export const metadata: Metadata = { title: "Audit Log" };

const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);
const UUID = /^[0-9a-f-]{36}$/i;

/** Read-only. The database rejects any UPDATE/DELETE on audit_log, even from its owner. */
export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const sp = await searchParams;
  const f: AuditFilters = {
    actor: one(sp.actor) && UUID.test(one(sp.actor)!) ? one(sp.actor) : undefined,
    action: one(sp.action),
    entity: one(sp.entity),
    match: one(sp.match) && UUID.test(one(sp.match)!) ? one(sp.match) : undefined,
    from: one(sp.from),
    to: one(sp.to),
    page: Math.max(0, Number(one(sp.page) ?? 0) || 0),
  };
  const [{ rows, hasMore }, facets, staff] = await Promise.all([listAudit(f), auditFacets(), listStaff()]);
  const qs = (page: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v && k !== "page") p.set(k, String(v));
    if (page) p.set("page", String(page));
    const s = p.toString();
    return s ? `?${s}` : "";
  };

  return (
    <>
      <PageTitle title="Audit log" description="Every privileged change, with who, when, and what changed. Entries can never be edited or deleted." />
      <Card>
        <FilterForm action="/admin/audit" label="Filter the audit log" values={{ actor: f.actor, action: f.action, entity: f.entity, from: f.from, to: f.to }} keep={{ match: f.match }}>
          <FilterSelect name="actor" value={f.actor} all="Anyone" options={staff.map((x) => ({ value: x.user_id, label: x.display_name }))} />
          <FilterSelect name="action" value={f.action} all="Any change" options={facets.actions.map((x) => ({ value: x, label: actionLabel(x) }))} className="w-[calc(50%-0.25rem)] sm:w-56" />
          <FilterSelect name="entity" value={f.entity} all="Any record" options={facets.entities.map((x) => ({ value: x, label: thingLabel(x) }))} />
          <label className="flex items-center gap-1.5 text-[13px] text-ink-muted">
            From
            <input type="date" name="from" defaultValue={f.from} className={`${inputCls} w-38!`} />
          </label>
          <label className="flex items-center gap-1.5 text-[13px] text-ink-muted">
            to
            <input type="date" name="to" defaultValue={f.to} className={`${inputCls} w-38!`} />
          </label>
        </FilterForm>
        <ActiveFilters
          chips={[
            f.match && { label: "One match", key: "match" },
            f.actor && { label: staff.find((x) => x.user_id === f.actor)?.display_name ?? "One person", key: "actor" },
            f.action && { label: actionLabel(f.action), key: "action" },
            f.entity && { label: thingLabel(f.entity), key: "entity" },
            f.from && { label: `From ${f.from}`, key: "from" },
            f.to && { label: `To ${f.to}`, key: "to" },
          ]
            .filter((c): c is { label: string; key: string } => !!c)
            .map((c) => ({ label: c.label, href: withQuery("/admin/audit", { ...f, page: undefined }, { [c.key]: undefined }) }))}
          clear="/admin/audit"
        />
        {rows.length === 0 ? (
          <Empty title="No audit entries match" />
        ) : (
          <ol className="mt-3 divide-y divide-line border-t border-line">
            {rows.map((a) => (
              <li key={a.id}>
                <details>
                  <summary className="-mx-4 cursor-pointer list-none px-4 py-2.5 hover:bg-subtle [&::-webkit-details-marker]:hidden">
                    <span className="grid items-baseline gap-x-3 gap-y-0.5 text-sm sm:grid-cols-[11.5rem_minmax(0,1fr)_10rem_auto]">
                      <span className="text-[13px] text-ink-muted tabular-nums">{formatWatDateTime(a.created_at)}</span>
                      <span className="min-w-0 font-medium">
                        {actionWords(a.action, a.entity_type)}
                        <span className="ml-2 font-mono text-[11px] font-normal break-all text-ink-faint">{a.action}</span>
                      </span>
                      <span className="truncate">{a.actor?.display_name ?? <span className="text-ink-muted">System</span>}</span>
                      <span className="text-right text-[13px] font-semibold text-brand-fg max-sm:text-left">See change</span>
                    </span>
                  </summary>
                  <div className="mb-3 rounded-lg border border-line bg-canvas p-3">
                    <JsonDiff before={a.before_state} after={a.after_state} />
                    <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
                      {recordHref(a.entity_type, a.entity_id, a.match_id) && a.action !== "ADMIN_DELETE" && (
                        <Link href={recordHref(a.entity_type, a.entity_id, a.match_id)!} className="font-semibold text-brand-fg underline">
                          Open the record
                        </Link>
                      )}
                      {a.entity_id && <span className="font-mono text-[11px] break-all">{a.entity_type} {a.entity_id}</span>}
                    </p>
                  </div>
                </details>
              </li>
            ))}
          </ol>
        )}
        <nav aria-label="Pages" className="mt-4 flex justify-between gap-2">
          {f.page ? (
            <Link href={`/admin/audit${qs(f.page - 1)}`} className={btn.secondary}>
              ← Newer
            </Link>
          ) : (
            <span />
          )}
          {hasMore && (
            <Link href={`/admin/audit${qs((f.page ?? 0) + 1)}`} className={btn.secondary}>
              Older →
            </Link>
          )}
        </nav>
      </Card>
    </>
  );
}
