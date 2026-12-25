"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { btn, inputCls, selectCls } from "@/components/admin/ui";
import {
  CONSENT_OPTIONS,
  MEDIA_KIND_LABEL,
  parseVideoUrl,
  PHOTO_CATEGORIES,
  STORY_CATEGORIES,
  VIDEO_CATEGORIES,
  VIDEO_PROVIDERS,
  type MediaKind,
  type PeopleConsent,
} from "@/lib/media/core";
import { deleteMediaItem, saveMediaItem } from "@/lib/media/desk-actions";
import type { DeskContext, MediaItemFull } from "@/lib/media/desk-data";
import { PhotosField, usePhotos } from "./PhotosField";

const CATS: Record<MediaKind, readonly (readonly [string, string])[]> = { PHOTOS: PHOTO_CATEGORIES, VIDEO: VIDEO_CATEGORIES, STORY: STORY_CATEGORIES };

/**
 * One form for photos, videos and story proposals. Drafts can be saved at any
 * time; "Submit for review" sends the item to the editors. Nothing a
 * contributor does is public until an administrator publishes it.
 */
export function MediaEditor({
  kind,
  ctx,
  userId,
  isAdmin,
  item,
  previews = {},
  backHref = "/media-desk",
}: {
  kind: MediaKind;
  ctx: DeskContext;
  userId: string;
  isAdmin: boolean;
  item?: MediaItemFull | null;
  previews?: Record<string, string>;
  backHref?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const editable = !item || isAdmin || item.status === "DRAFT" || item.status === "CHANGES_REQUESTED";

  const [teamId, setTeamId] = useState(item?.team_id ?? (ctx.teams.length === 1 ? ctx.teams[0].id : ""));
  const [matchId, setMatchId] = useState(item?.match_id ?? "");
  const [competitionId, setCompetitionId] = useState(item?.competition_id ?? "");
  const [playerIds, setPlayerIds] = useState<string[]>(item?.player_ids ?? []);
  const [title, setTitle] = useState(item?.title ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [body, setBody] = useState(item?.body ?? "");
  const [category, setCategory] = useState(item?.category && item.category !== "OTHER" ? item.category : CATS[kind][0][0]);
  const [videoUrl, setVideoUrl] = useState(item?.video_id ? VIDEO_PROVIDERS.youtube.watchUrl(item.video_id) : "");
  const [credit, setCredit] = useState(item?.credit ?? "");
  const [consent, setConsent] = useState<PeopleConsent | "">((item?.people_consent as PeopleConsent) ?? "");
  const [rights, setRights] = useState(Boolean(item?.rights_confirmed_at));

  const video = useMemo(() => parseVideoUrl(videoUrl), [videoUrl]);
  const teamMatches = useMemo(() => ctx.matches.filter((m) => !teamId || m.home_team_id === teamId || m.away_team_id === teamId), [ctx.matches, teamId]);
  const teamPlayers = useMemo(() => ctx.players.filter((p) => p.team_id === teamId), [ctx.players, teamId]);
  const folder = teamId || (isAdmin ? "admin" : "");
  const photoState = usePhotos({ initial: item?.photos ?? [], previews, folder, userId, onError: (text) => setMessage({ ok: false, text }) });
  const { photos, uploading } = photoState;
  // Photos are stored in the team's folder: the team is fixed once photos exist.
  const teamLocked = !isAdmin && photos.length > 0;

  function payload(submit: boolean) {
    return {
      id: item?.id ?? "",
      kind,
      submit,
      team_id: teamId,
      match_id: matchId,
      competition_id: matchId ? "" : competitionId,
      player_ids: playerIds,
      title,
      description,
      body,
      category,
      video_id: kind === "VIDEO" ? (video?.id ?? "") : "",
      credit,
      consent,
      rights,
      photos: photoState.saved(),
    };
  }

  function save(submit: boolean) {
    setMessage(null);
    if (kind === "VIDEO" && videoUrl.trim() && !video) {
      setMessage({ ok: false, text: "That link is not a YouTube video link. Paste the link from the YouTube Share button." });
      return;
    }
    start(async () => {
      const res = await saveMediaItem(payload(submit));
      if (!res?.ok) {
        setMessage({ ok: false, text: res?.error ?? "Could not save." });
        return;
      }
      setMessage({ ok: true, text: res.message ?? "Saved." });
      const id = res.data?.id;
      if (!item && id) router.replace(`${backHref}/${id}`);
      else router.refresh();
    });
  }

  const label = "mb-1 block text-sm font-bold";
  const hint = "mt-1 text-xs text-ink-muted";

  return (
    <div className="space-y-5">
      {item?.feedback && (item.status === "CHANGES_REQUESTED" || item.status === "REJECTED" || item.status === "REMOVED") && (
        <div role="status" className="rounded-xl border border-warn/40 bg-warn-soft p-3 text-sm">
          <p className="font-bold text-warn">Editor&apos;s note</p>
          <p className="mt-1 whitespace-pre-line">{item.feedback}</p>
        </div>
      )}
      {!editable && (
        <p className="rounded-xl border border-line bg-subtle p-3 text-sm text-ink-muted">
          This {MEDIA_KIND_LABEL[kind].toLowerCase()} is with the editors, so it cannot be changed now. If they ask for changes, you can edit it again.
        </p>
      )}

      <fieldset disabled={!editable || pending} className="space-y-5">
        <section className="space-y-4 rounded-xl border border-line bg-surface p-4">
          <div>
            <label className={label} htmlFor="m-team">
              Team
            </label>
            <select
              id="m-team"
              className={selectCls}
              value={teamId}
              disabled={teamLocked}
              onChange={(e) => {
                setTeamId(e.target.value);
                setMatchId("");
                setPlayerIds([]);
              }}
            >
              {(ctx.teams.length !== 1 || isAdmin) && <option value="">{isAdmin ? "No team (general)" : "Choose a team"}</option>}
              {ctx.teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            {teamLocked && <p className={hint}>The team cannot change after photos are added. Remove the photos to change it.</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="m-match">
                Match <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <select id="m-match" className={selectCls} value={matchId} onChange={(e) => setMatchId(e.target.value)}>
                <option value="">Not about one match</option>
                {teamMatches.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} · {new Date(m.scheduled_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" })}
                    {m.competition ? ` · ${m.competition}` : ""}
                  </option>
                ))}
              </select>
            </div>
            {!matchId && (
              <div>
                <label className={label} htmlFor="m-comp">
                  Competition <span className="font-normal text-ink-muted">(optional)</span>
                </label>
                <select id="m-comp" className={selectCls} value={competitionId} onChange={(e) => setCompetitionId(e.target.value)}>
                  <option value="">None</option>
                  {ctx.competitions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div>
            <label className={label} htmlFor="m-cat">
              Category
            </label>
            <select id="m-cat" className={selectCls} value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATS[kind].map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </section>

        {kind === "VIDEO" && (
          <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
            <label className={label} htmlFor="m-video">
              YouTube link
            </label>
            <input id="m-video" className={inputCls} inputMode="url" placeholder="https://youtu.be/…" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} />
            <p className={hint}>Upload the video to your team&apos;s YouTube channel first (public or unlisted), then paste its link. Videos are never uploaded to this site.</p>
            {videoUrl.trim() && !video && <p className="text-sm font-semibold text-loss">Not a YouTube video link.</p>}
            {video && (
              // eslint-disable-next-line @next/next/no-img-element -- remote thumbnail, no optimisation needed
              <img src={VIDEO_PROVIDERS.youtube.thumbnail(video.id)} alt="Video preview" className="aspect-video w-full max-w-md rounded-lg border border-line object-cover" />
            )}
          </section>
        )}

        <section className="space-y-4 rounded-xl border border-line bg-surface p-4">
          <div>
            <label className={label} htmlFor="m-title">
              {kind === "STORY" ? "Headline idea" : "Title"}
            </label>
            <input id="m-title" className={inputCls} maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <label className={label} htmlFor="m-desc">
              {kind === "STORY" ? "One-line summary" : "Description"} <span className="font-normal text-ink-muted">(optional)</span>
            </label>
            <textarea id="m-desc" className={`${inputCls} min-h-20 py-2`} maxLength={kind === "STORY" ? 300 : 2000} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          {kind === "STORY" && (
            <div>
              <label className={label} htmlFor="m-body">
                Facts and notes
              </label>
              <textarea id="m-body" className={`${inputCls} min-h-48 py-2`} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} />
              <p className={hint}>Only facts you know: who, what, when, where, the score, scorers. Do not invent quotes. The editors write the final article.</p>
            </div>
          )}
          {teamPlayers.length > 0 && (
            <details className="rounded-lg border border-line p-3" open={playerIds.length > 0}>
              <summary className="cursor-pointer text-sm font-bold">Players featured ({playerIds.length})</summary>
              <div className="mt-3 grid max-h-64 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2">
                {teamPlayers.map((p) => (
                  <label key={p.id} className="flex min-h-10 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={playerIds.includes(p.id)}
                      onChange={(e) => setPlayerIds((ids) => (e.target.checked ? [...ids, p.id].slice(0, 30) : ids.filter((x) => x !== p.id)))}
                    />
                    {p.shirt != null && <span className="w-6 text-right text-ink-muted tabular-nums">{p.shirt}</span>}
                    {p.name}
                  </label>
                ))}
              </div>
            </details>
          )}
        </section>

        {kind !== "VIDEO" && <PhotosField state={photoState} disabled={!folder} />}

        <section className="space-y-4 rounded-xl border border-line bg-surface p-4">
          <div>
            <label className={label} htmlFor="m-credit">
              Credit <span className="font-normal text-ink-muted">(photographer / channel, optional)</span>
            </label>
            <input id="m-credit" className={inputCls} maxLength={120} value={credit} onChange={(e) => setCredit(e.target.value)} />
          </div>
          {kind !== "STORY" && (
            <fieldset>
              <legend className={label}>Who appears in this {kind === "VIDEO" ? "video" : "set"}?</legend>
              <div className="space-y-1">
                {CONSENT_OPTIONS.map(([v, l]) => (
                  <label key={v} className="flex min-h-10 items-center gap-2 text-sm">
                    <input type="radio" name="consent" className="size-5" checked={consent === v} onChange={() => setConsent(v)} />
                    {l}
                  </label>
                ))}
              </div>
              <p className={hint}>Do not submit images of under-18s without a parent or guardian&apos;s consent. Never include private details (phone numbers, ID cards, addresses).</p>
            </fieldset>
          )}
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0" checked={rights} onChange={(e) => setRights(e.target.checked)} />
            <span>I took this media or have permission to share it, and it is accurate. EKSU Sports Hub may publish it with credit.</span>
          </label>
        </section>
      </fieldset>

      {message && (
        <p role={message.ok ? "status" : "alert"} className={`rounded-lg border px-3 py-2 text-sm font-semibold ${message.ok ? "border-win/40 bg-win/10 text-win" : "border-loss/40 bg-live-soft text-loss"}`}>
          {message.text}
        </p>
      )}

      {editable && (
        <div className="sticky bottom-0 -mx-4 flex flex-wrap gap-2 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
          <button type="button" className={`${btn.primary} flex-1 sm:flex-none`} disabled={pending || uploading} onClick={() => save(true)}>
            {pending ? "Saving…" : isAdmin && item && item.created_by !== userId ? "Save changes" : "Submit for review"}
          </button>
          <button type="button" className={btn.secondary} disabled={pending || uploading} onClick={() => save(false)}>
            Save draft
          </button>
          {item && item.status === "DRAFT" && (
            <button
              type="button"
              className={btn.ghost}
              disabled={pending}
              onClick={() => {
                if (!confirm("Delete this draft and its photos?")) return;
                start(async () => {
                  const res = await deleteMediaItem(item.id);
                  if (res?.ok) router.replace(backHref);
                  else setMessage({ ok: false, text: res?.error ?? "Could not delete." });
                });
              }}
            >
              Delete draft
            </button>
          )}
          <Link href={backHref} className={btn.ghost}>
            Back
          </Link>
        </div>
      )}
    </div>
  );
}
