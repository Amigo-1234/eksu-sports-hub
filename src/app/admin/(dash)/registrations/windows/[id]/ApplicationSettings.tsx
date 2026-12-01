import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { ConfirmAction } from "@/components/admin/ConfirmAction";
import { Badge, btn, Card, Check, Field, inputCls } from "@/components/admin/ui";
import { publishRules, saveRulesDraft, saveWindowApplication } from "@/lib/admin/actions/registrations";
import type { WindowApplication } from "@/lib/admin/data/registrations";
import { formatWatDateTime } from "@/lib/admin/time";

const KINDS = [
  ["FACULTY", "Faculty teams"],
  ["DEPARTMENT", "Departmental teams"],
  ["OTHER", "Other teams (clubs, hostels…)"],
] as const;

/** Competition-application settings (eligibility, squad limits, visibility) for one window. */
export function ApplicationSettings({ windowId, a }: { windowId: string; a: WindowApplication }) {
  return (
    <Card
      title="Team applications"
      description="Teams apply with their whole squad; approving enters the team in the competition. Leave a limit empty until the Sports Directorate confirms it."
      actions={a.application_mode ? <Badge tone="ok">On</Badge> : <Badge tone="muted">Off</Badge>}
    >
      <ActionForm action={saveWindowApplication} className="space-y-3">
        <input type="hidden" name="window_id" value={windowId} />
        <Check
          name="application_mode"
          label="This window takes team applications"
          defaultChecked={a.application_mode}
          hint="Public form at /register/<link name>/apply while the window is open. Not affected by the old registration switch."
        />
        <fieldset>
          <legend className="mb-1 text-sm font-bold">Who can enter</legend>
          {KINDS.map(([k, label]) => (
            <Check key={k} name={`kind_${k}`} label={label} defaultChecked={a.eligible_kinds.includes(k)} />
          ))}
        </fieldset>
        <Check name="allow_new_teams" label="Accept new teams" defaultChecked={a.allow_new_teams} hint="New teams stay private until you approve them." />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Minimum squad">
            <input name="min_squad" inputMode="numeric" defaultValue={a.min_squad ?? ""} className={inputCls} placeholder="Not set" />
          </Field>
          <Field label="Maximum squad">
            <input name="max_squad" inputMode="numeric" defaultValue={a.max_squad ?? ""} className={inputCls} placeholder="Not set" />
          </Field>
        </div>
        <Field label="Entries allowed per faculty" hint="Leave empty until confirmed. Until then, several applications from one faculty are flagged for review, not blocked. Once set, approval stops at the limit.">
          <input name="max_entries_per_faculty" inputMode="numeric" defaultValue={a.max_entries_per_faculty ?? ""} className={inputCls} placeholder="Not set" />
        </Field>
        <Check name="show_participants" label="Show approved teams publicly" defaultChecked={a.show_participants} hint="Only approved teams; never pending ones." />
        <Field label="Fees (only once confirmed by the Sports Directorate)" hint="Shown to applicants as written. Leave empty if no fee is confirmed.">
          <textarea name="fee_note" rows={2} maxLength={500} defaultValue={a.fee_note} className={`${inputCls} h-auto py-2`} />
        </Field>
        <Submit className={btn.primary}>Save settings</Submit>
      </ActionForm>
      <p className="mt-3 text-sm text-ink-muted">
        {a.approved} approved application{a.approved === 1 ? "" : "s"} · {a.entries} team{a.entries === 1 ? "" : "s"} entered in the competition.{" "}
        {a.approved > 0 && (
          <a href={`/admin/registrations/windows/${windowId}/export`} className="font-semibold text-brand-700 underline">
            Export approved teams (CSV)
          </a>
        )}
      </p>
    </Card>
  );
}

/** Versioned competition rules: edit a draft, publish to freeze it. */
export function RulesEditor({ a }: { a: WindowApplication }) {
  const draft = a.rules.find((r) => r.status === "DRAFT");
  const published = a.rules.filter((r) => r.status === "PUBLISHED");
  const latest = published[0];
  return (
    <Card
      title="Competition rules"
      description="Until a version is published, applicants see “Official competition rules awaiting publication”. Published versions cannot be edited: applicants accepted them."
    >
      <ActionForm action={saveRulesDraft} className="space-y-3">
        <input type="hidden" name="competition_id" value={a.competition_id} />
        {draft && <input type="hidden" name="rules_id" value={draft.id} />}
        <Field label={draft ? `Draft · version ${draft.version}` : `New version ${(a.rules[0]?.version ?? 0) + 1}`}>
          <textarea name="body" rows={12} maxLength={30000} required defaultValue={draft?.body ?? latest?.body ?? ""} className={`${inputCls} h-auto py-2 font-mono text-sm`} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Submit className={btn.secondary}>Save draft</Submit>
        </div>
      </ActionForm>
      {draft && (
        <div className="mt-3">
          <ConfirmAction
            action={publishRules}
            hidden={{ rules_id: draft.id }}
            trigger={`Publish version ${draft.version}`}
            triggerClass={btn.primary}
            tone="primary"
            title={`Publish rules version ${draft.version}?`}
            body="It becomes public on the registration page and new applicants must accept it. It can no longer be edited; changes need a new version."
            confirmLabel="Publish"
          />
        </div>
      )}
      {published.length > 0 && (
        <ul className="mt-4 space-y-1 text-sm">
          {published.map((r) => (
            <li key={r.id}>
              <span className="font-semibold">Version {r.version}</span> · published {r.published_at ? formatWatDateTime(r.published_at) : ""}
              {r.id === latest?.id && <span className="ml-2 text-xs font-bold text-win">current</span>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
