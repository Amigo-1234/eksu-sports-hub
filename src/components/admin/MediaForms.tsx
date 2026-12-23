"use client";

import Link from "next/link";
import {
  assignMediaRep,
  deleteOrphanUploads,
  inviteMediaRep,
  mediaToNews,
  publishMedia,
  purgeMedia,
  reviewMedia,
  revokeMediaRep,
  setMediaRepActive,
  unassignMediaRep,
} from "@/lib/admin/actions/media";
import { ActionForm, FormMessage, Submit } from "./ActionForm";
import { ConfirmAction } from "./ConfirmAction";
import { OneTimeLink } from "./LinkForms";
import { btn, Field, inputCls, selectCls } from "./ui";

type TeamOpt = { id: string; name: string };

const NOTE_REQUIRED = new Set(["REQUEST_CHANGES", "REJECT", "REMOVE"]);
const LABEL: Record<string, string> = {
  START_REVIEW: "Start review",
  APPROVE: "Approve",
  REQUEST_CHANGES: "Request changes",
  REJECT: "Reject",
  UNPUBLISH: "Unpublish",
  REMOVE: "Remove from site",
};

/** Editorial decisions. Notes are shown to the contributor. */
export function ReviewForm({ id, actions }: { id: string; actions: string[] }) {
  const decisions = actions.filter((a) => a in LABEL);
  if (decisions.length === 0) return null;
  return (
    <ActionForm
      action={reviewMedia}
      resetOnSuccess
      render={() => (
        <div className="space-y-3">
          <input type="hidden" name="id" value={id} />
          <Field label="Note to contributor" hint="Required to request changes, reject or remove. Be specific and kind.">
            <textarea name="note" maxLength={2000} className={`${inputCls} min-h-20 py-2`} />
          </Field>
          <div className="flex flex-wrap gap-2">
            {decisions.map((a) => (
              <Submit key={a} name="action" value={a} className={a === "APPROVE" ? btn.primary : a === "REJECT" || a === "REMOVE" ? btn.danger : btn.secondary}>
                {LABEL[a]}
                {NOTE_REQUIRED.has(a) ? " *" : ""}
              </Submit>
            ))}
          </div>
        </div>
      )}
    />
  );
}

export function PublishForm({ id, kind }: { id: string; kind: string }) {
  return (
    <ActionForm
      action={publishMedia}
      render={({ state }) => (
        <div className="space-y-3">
          <input type="hidden" name="id" value={id} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="featured" className="size-5" />
            Feature at the top of the Media Centre
          </label>
          <Submit className={btn.primary} pendingLabel="Publishing…">
            Publish {kind === "VIDEO" ? "video" : "photos"}
          </Submit>
          {state?.ok && state.data?.slug && (
            <p className="text-sm">
              <Link href={`/media/${state.data.slug}`} className="font-bold text-brand-700 underline">
                View on the site
              </Link>
            </p>
          )}
        </div>
      )}
    />
  );
}

export function ToNewsForm({ id }: { id: string }) {
  return (
    <ActionForm
      action={mediaToNews}
      render={({ state }) => (
        <div className="space-y-2">
          <input type="hidden" name="id" value={id} />
          <Submit className={btn.secondary} pendingLabel="Creating…">
            Create news draft
          </Submit>
          <p className="text-xs text-ink-muted">Copies the notes and up to 12 photos into a newsroom draft, credited to the contributor. Nothing is published.</p>
          {state?.ok && state.data?.postId && (
            <Link href={`/admin/news/${state.data.postId}`} className="text-sm font-bold text-brand-700 underline">
              Open the draft
            </Link>
          )}
        </div>
      )}
    />
  );
}

export function PurgeForm({ id }: { id: string }) {
  return (
    <ConfirmAction
      action={purgeMedia}
      hidden={{ id }}
      trigger="Delete files"
      triggerClass={btn.small}
      title="Delete the uploaded files?"
      body="Frees storage. The record, notes and history are kept for the audit trail. This cannot be undone."
      confirmLabel="Delete files"
    />
  );
}

export function OrphansForm() {
  return (
    <ActionForm action={deleteOrphanUploads}>
      <Submit className={btn.small} pendingLabel="Cleaning…">
        Delete unused uploads
      </Submit>
    </ActionForm>
  );
}

export function InviteRepForm({ teams }: { teams: TeamOpt[] }) {
  return (
    <ActionForm
      action={inviteMediaRep}
      resetOnSuccess
      hideMessage
      render={({ state }) => (
        <>
          <div className="space-y-3">
            <Field label="Email">
              <input type="email" name="email" required autoComplete="off" className={inputCls} />
            </Field>
            <Field label="Name">
              <input name="display_name" required maxLength={80} className={inputCls} />
            </Field>
            <Field label="Team">
              <select name="team_id" required defaultValue="" className={selectCls}>
                <option value="" disabled>
                  Choose a team
                </option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </Field>
            <Submit className={`${btn.primary} w-full`} pendingLabel="Creating…">
              Create account & invite link
            </Submit>
          </div>
          <FormMessage state={state} />
          {state?.ok && state.data?.link && <OneTimeLink key={state.at} link={state.data.link} />}
        </>
      )}
    />
  );
}

export function AssignTeamForm({ userId, teams }: { userId: string; teams: TeamOpt[] }) {
  return (
    <ActionForm action={assignMediaRep} className="flex gap-2">
      <input type="hidden" name="user_id" value={userId} />
      <select name="team_id" required defaultValue="" aria-label="Team to assign" className={`${selectCls} h-9 text-[13px]`}>
        <option value="" disabled>
          Add team…
        </option>
        {teams.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      <Submit className={btn.small}>Assign</Submit>
    </ActionForm>
  );
}

export function UnassignTeamButton({ userId, teamId, name }: { userId: string; teamId: string; name: string }) {
  return (
    <ConfirmAction
      action={unassignMediaRep}
      hidden={{ user_id: userId, team_id: teamId }}
      trigger="Remove"
      triggerClass="text-xs font-semibold text-ink-muted underline"
      title={`Remove ${name}?`}
      body="They will no longer be able to submit for this team. Past submissions are kept."
      confirmLabel="Remove team"
    />
  );
}

export function RepActiveButton({ userId, active }: { userId: string; active: boolean }) {
  return (
    <ConfirmAction
      action={setMediaRepActive}
      hidden={{ user_id: userId, active: active ? "0" : "1" }}
      trigger={active ? "Suspend" : "Reactivate"}
      triggerClass={btn.small}
      tone={active ? "danger" : "primary"}
      title={active ? "Suspend this representative?" : "Reactivate this representative?"}
      body={active ? "They are signed out of the media desk and cannot submit. Their submissions stay." : "They can sign in and submit for their assigned teams again."}
      confirmLabel={active ? "Suspend" : "Reactivate"}
    />
  );
}

export function RevokeRepButton({ userId, teamIds }: { userId: string; teamIds: string[] }) {
  return (
    <ActionForm action={revokeMediaRep}>
      <input type="hidden" name="user_id" value={userId} />
      {teamIds.map((t) => (
        <input key={t} type="hidden" name="team_id" value={t} />
      ))}
      <Submit className="text-xs font-semibold text-loss underline" pendingLabel="Revoking…">
        Revoke media access
      </Submit>
    </ActionForm>
  );
}
