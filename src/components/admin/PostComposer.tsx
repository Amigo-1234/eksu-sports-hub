"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { MediaPost } from "@/components/media/MediaCards";
import { PhotosField, usePhotos } from "@/components/media/PhotosField";
import { ShareButton } from "@/components/media/ShareButton";
import { reviewMedia, saveOfficialPost } from "@/lib/admin/actions/media";
import { brandFor, VC_CUP_2026_2027_ID } from "@/lib/competition-brands";
import { CONSENT_OPTIONS, parseVideoUrl, PHOTO_CATEGORIES, VIDEO_CATEGORIES, VIDEO_PROVIDERS } from "@/lib/media/core";
import { deleteMediaItem } from "@/lib/media/desk-actions";
import type { DeskContext, MediaItemFull } from "@/lib/media/desk-data";
import type { MediaCard } from "@/lib/media/public";
import { PLATFORM_PUBLISHER, type Publisher } from "@/lib/media/publisher";
import type { Team } from "@/lib/types";
import { CaptionButton } from "./CaptionStudio";
import { ConfirmAction } from "./ConfirmAction";
import { btn, Card, inputCls, selectCls } from "./ui";
import { useVideoUpload, VideoField } from "./VideoField";

const label = "mb-1 block text-sm font-bold";
const optional = <span className="font-normal text-ink-muted">(optional)</span>;

/** One choice out of two or three, as large tappable cards. */
function Choice<T extends string>({ legend, value, options, onChange }: { legend: string; value: T; options: [T, React.ReactNode][]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className={label}>{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map(([v, content]) => (
          <label key={v} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm font-semibold has-focus-visible:outline-2 ${value === v ? "border-brand-700 bg-brand-50" : "border-line-strong hover:bg-subtle"}`}>
            <input type="radio" className="size-5 accent-brand-700" checked={value === v} onChange={() => onChange(v)} />
            {content}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Create or edit an administrator's own post, on one screen: who publishes,
 * the video or photos, title and caption, the competition, then publish. No
 * review queue; Postgres allows this to administrators only.
 */
export function PostComposer({ ctx, userId, item, previews = {}, videoUrl: savedVideoUrl, match: startMatch }: { ctx: DeskContext; match?: DeskContext["matches"][number]; userId: string; item?: MediaItemFull | null; previews?: Record<string, string>; videoUrl?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [postId, setPostId] = useState(item?.id ?? "");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [publishedSlug, setPublishedSlug] = useState("");
  const [tried, setTried] = useState(false);
  const live = item?.status === "PUBLISHED";

  const [publisher, setPublisher] = useState<Publisher>(item?.publisher ?? "PLATFORM");
  const [teamId, setTeamId] = useState(item?.team_id ?? "");
  const [kind, setKind] = useState<"VIDEO" | "PHOTOS">(item?.kind === "PHOTOS" ? "PHOTOS" : "VIDEO");
  const [source, setSource] = useState<"FILE" | "YOUTUBE">(item?.video_id ? "YOUTUBE" : "FILE");
  const [link, setLink] = useState(item?.video_id ? VIDEO_PROVIDERS.youtube.watchUrl(item.video_id) : "");
  const [title, setTitle] = useState(item?.title ?? "");
  const [caption, setCaption] = useState(item?.description ?? "");
  const [competitionId, setCompetitionId] = useState(item?.competition_id ?? startMatch?.competition_id ?? "");
  const [matchId, setMatchId] = useState(item?.match_id ?? startMatch?.id ?? "");
  const [teamIds, setTeamIds] = useState<string[]>(item?.team_ids ?? []);
  const [playerIds, setPlayerIds] = useState<string[]>(item?.player_ids ?? []);
  const [category, setCategory] = useState(item?.category ?? "PROMO");
  const [credit, setCredit] = useState(item?.credit ?? "");
  const [consent, setConsent] = useState(item?.people_consent ?? "");
  const [rights, setRights] = useState(Boolean(item?.rights_confirmed_at));
  const [featured, setFeatured] = useState(item?.featured ?? false);
  const [now] = useState(() => new Date().toISOString());

  const cover = item?.kind === "VIDEO" ? (item.photos[0] ?? null) : null;
  const video = useVideoUpload({ initial: item?.video_file ?? null, initialUrl: savedVideoUrl, initialCover: cover, initialCoverUrl: cover ? previews[cover.path] : undefined, userId });
  const photos = usePhotos({ initial: item?.kind === "PHOTOS" ? item.photos : [], previews, folder: "admin", userId, onError: (text) => setMessage({ ok: false, text }) });
  const youtube = useMemo(() => parseVideoUrl(link), [link]);
  const busy = video.busy || photos.uploading;

  // Leaving during an upload would lose it.
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const competitions = useMemo(
    () =>
      ctx.competitions
        .map((c) => ({ id: c.id, name: brandFor(c.id)?.media?.fullName ?? c.name, label: brandFor(c.id)?.media?.label ?? c.name }))
        .sort((a, b) => Number(b.id === VC_CUP_2026_2027_ID) - Number(a.id === VC_CUP_2026_2027_ID) || a.name.localeCompare(b.name)),
    [ctx.competitions],
  );
  const matches = ctx.matches.filter((m) => (!competitionId || m.competition_id === competitionId) && (publisher === "PLATFORM" || !teamId || m.home_team_id === teamId || m.away_team_id === teamId));
  const match = ctx.matches.find((m) => m.id === matchId);
  const aboutTeams = new Set([...(publisher === "TEAM" ? [teamId] : teamIds), ...(match ? [match.home_team_id, match.away_team_id] : [])]);
  const players = ctx.players.filter((p) => aboutTeams.has(p.team_id) || playerIds.includes(p.id));
  const teamName = (id: string) => ctx.teams.find((t) => t.id === id)?.name ?? "Team";

  const categories: readonly (readonly [string, string])[] = kind === "VIDEO" ? VIDEO_CATEGORIES : PHOTO_CATEGORIES;
  const currentCategory = categories.some(([v]) => v === category) ? category : categories[0][0];

  /** What is still missing before it can go live, in the order of the form. */
  const missing = [
    publisher === "TEAM" && !teamId && "choose the team",
    kind === "PHOTOS" && photos.saved().length === 0 && "add photos",
    kind === "VIDEO" && source === "YOUTUBE" && !youtube && "paste a YouTube link",
    kind === "VIDEO" && source === "FILE" && !video.file && (video.progress !== null ? "wait for the upload" : "choose the video"),
    kind === "VIDEO" && source === "FILE" && video.file && !video.cover && "choose a cover image",
    !title.trim() && "add a title",
    !consent && "say who appears",
    !rights && "confirm the rights",
  ].filter((m): m is string => Boolean(m));

  const payload = () => ({
    id: postId,
    kind,
    publisher,
    team_id: publisher === "TEAM" ? teamId : "",
    team_ids: publisher === "PLATFORM" ? teamIds : [],
    match_id: matchId,
    competition_id: matchId ? "" : competitionId,
    player_ids: playerIds,
    title: title.trim(),
    description: caption.trim(),
    category: currentCategory,
    credit: credit.trim(),
    consent,
    rights,
    video_id: kind === "VIDEO" && source === "YOUTUBE" ? (youtube?.id ?? "") : "",
    video_file: kind === "VIDEO" && source === "FILE" ? video.file : null,
    photos: kind === "PHOTOS" ? photos.saved() : source === "FILE" && video.cover ? [{ ...video.cover, alt: title.trim() }] : [],
  });

  function save(publish: boolean) {
    setMessage(null);
    setTried(publish);
    if (publish && missing.length) return;
    start(async () => {
      const res = await saveOfficialPost(payload(), { publish, featured }).catch(() => null);
      if (res?.data?.id) setPostId(res.data.id);
      if (!res?.ok) return setMessage({ ok: false, text: res?.error ?? "Could not reach the server. Check your connection and try again." });
      setMessage({ ok: true, text: res.message ?? "Saved." });
      if (publish && !live) {
        setPublishedSlug(res.data?.slug ?? "");
        window.scrollTo({ top: 0 });
      }
      if (!item && !publish && res.data?.id) router.replace(`/admin/media/${res.data.id}`);
      else if (item) router.refresh();
    });
  }

  if (publishedSlug) {
    return (
      <Card title="Published">
        <p className="text-sm">
          <strong>{title}</strong> is live in the Media Centre as {publisher === "PLATFORM" ? PLATFORM_PUBLISHER.name : teamName(teamId)}.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`/media/${publishedSlug}`} className={btn.primary}>
            View post
          </Link>
          <CaptionButton source={{ type: "media", id: postId }} className={btn.secondary} />
          <ShareButton path={`/media/${publishedSlug}`} title={title} className={btn.secondary} />
          <Link href="/admin/media?status=OFFICIAL" className={btn.secondary}>
            My official posts
          </Link>
        </div>
      </Card>
    );
  }

  const team = ctx.teams.find((t) => t.id === teamId);
  const asTeam = (t: { id: string; name: string; short_name: string }): Team => ({ id: t.id, name: t.name, shortName: t.short_name, code: t.short_name.slice(0, 3).toUpperCase(), kind: "club", category: "men", colors: { primary: "#6d1430", secondary: "#ffffff" } });
  const chosen = competitions.find((c) => c.id === (match?.competition_id ?? competitionId));
  const preview: MediaCard = {
    id: "preview", slug: item?.slug ?? "preview", kind, category: currentCategory, title: title || "Your title", description: caption,
    publisher, teamId: teamId || null, taggedTeamIds: teamIds, team: null, matchId: matchId || null, competitionId: chosen?.id ?? null,
    competition: chosen ? { id: chosen.id, name: chosen.label, shortName: null } : null, playerIds,
    videoProvider: source === "YOUTUBE" ? "youtube" : "upload", videoId: source === "YOUTUBE" ? (youtube?.id ?? null) : null,
    video: source === "FILE" && video.url ? { src: video.url, width: video.checked?.width ?? video.file?.width ?? 16, height: video.checked?.height ?? video.file?.height ?? 9, duration: 0 } : null,
    photos:
      kind === "PHOTOS"
        ? photos.photos.filter((p) => p.preview && !p.error).map((p) => ({ src: p.preview!, thumb: p.preview!, width: p.width || 4, height: p.height || 3, alt: p.caption ?? "" }))
        : video.coverUrl
          ? [{ src: video.coverUrl, thumb: video.coverUrl, width: 16, height: 9, alt: "" }]
          : [],
    cover: null, credit, featured, publishedAt: item?.published_at ?? now, updatedAt: now,
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="min-w-0 space-y-5">
        <Card>
          <div className="space-y-5">
            <Choice<Publisher>
              legend="Publish as"
              value={publisher}
              onChange={setPublisher}
              options={[
                [
                  "PLATFORM",
                  <span key="p" className="flex items-center gap-2.5">
                    <Image src={PLATFORM_PUBLISHER.logo} alt="" width={28} height={28} />
                    <span>
                      {PLATFORM_PUBLISHER.name} <span className="block text-xs font-normal text-ink-muted">Official</span>
                    </span>
                  </span>,
                ],
                ["TEAM", "A team"],
              ]}
            />
            {publisher === "TEAM" && (
              <select aria-label="Team that is publishing" className={selectCls} value={teamId} onChange={(e) => { setTeamId(e.target.value); setMatchId(""); }}>
                <option value="">Choose the team</option>
                {ctx.teams.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            )}
            {!item && !postId && (
              <Choice legend="Type" value={kind} onChange={setKind} options={[["VIDEO", "Video"], ["PHOTOS", "Photos"]]} />
            )}
            {kind === "VIDEO" ? (
              <>
                <Choice legend="Video from" value={source} onChange={setSource} options={[["FILE", "Upload from this device"], ["YOUTUBE", "YouTube link"]]} />
                {source === "FILE" ? (
                  <VideoField state={video} />
                ) : (
                  <div>
                    <label className={label} htmlFor="p-link">YouTube link</label>
                    <input id="p-link" className={inputCls} inputMode="url" autoComplete="off" placeholder="https://youtu.be/…" value={link} onChange={(e) => setLink(e.target.value)} />
                    {link.trim() && !youtube ? (
                      <p role="alert" className="mt-1 text-sm font-semibold text-loss">Not a YouTube video link. Paste the one from YouTube&apos;s Share button.</p>
                    ) : (
                      <p className="mt-1 text-xs text-ink-muted">Best for long or large videos. The video must be public or unlisted, with embedding allowed.</p>
                    )}
                  </div>
                )}
              </>
            ) : (
              <PhotosField state={photos} />
            )}
          </div>
        </Card>

        <Card>
          <div className="space-y-4">
            <div>
              <label className={label} htmlFor="p-title">Title</label>
              <input id="p-title" className={inputCls} maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div>
              <label className={label} htmlFor="p-caption">Caption {optional}</label>
              <textarea id="p-caption" className={`${inputCls} min-h-24 py-2`} maxLength={2000} value={caption} onChange={(e) => setCaption(e.target.value)} />
            </div>
            <CaptionButton
              label={kind === "VIDEO" ? "Help me write the title and description" : "Help me write the caption"}
              className={btn.small}
              hint="Choose the match, teams and players below first. They give the text its facts."
              source={() => ({
                type: "draft", id: postId || null, video: kind === "VIDEO", category: currentCategory, title, description: caption, matchId: matchId || null, competitionId: competitionId || null,
                teamIds: publisher === "TEAM" ? [teamId].filter(Boolean) : teamIds, playerIds,
              })}
              onUse={(channel, text) => (channel === "title" ? setTitle(text.slice(0, 140)) : setCaption(text.slice(0, 2000)))}
            />
            <div>
              <label className={label} htmlFor="p-comp">Competition {optional}</label>
              <select id="p-comp" className={selectCls} value={match?.competition_id ?? competitionId} onChange={(e) => { setCompetitionId(e.target.value); setMatchId(""); }}>
                <option value="">None</option>
                {competitions.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <details className="rounded-xl border border-line p-3" open={Boolean(item && (item.match_id || item.team_ids.length || item.player_ids.length))}>
              <summary className="flex min-h-8 cursor-pointer items-center text-sm font-bold">Match, teams, players and credit&nbsp;{optional}</summary>
              <div className="mt-3 space-y-4">
                <div>
                  <label className={label} htmlFor="p-match">Match</label>
                  <select id="p-match" className={selectCls} value={matchId} onChange={(e) => { setMatchId(e.target.value); const m = ctx.matches.find((x) => x.id === e.target.value); if (m) setCompetitionId(m.competition_id); }}>
                    <option value="">Not about one match</option>
                    {matches.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label} · {new Date(m.scheduled_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" })}
                      </option>
                    ))}
                  </select>
                </div>
                {publisher === "PLATFORM" && (
                  <div>
                    <label className={label} htmlFor="p-teams">Teams</label>
                    <select id="p-teams" className={selectCls} value="" disabled={teamIds.length >= 20} onChange={(e) => e.target.value && setTeamIds((ids) => [...new Set([...ids, e.target.value])])}>
                      <option value="">Add a team…</option>
                      {ctx.teams.filter((t) => !teamIds.includes(t.id)).map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                    {teamIds.length > 0 && (
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {teamIds.map((id) => (
                          <li key={id}>
                            <button type="button" className={btn.small} onClick={() => setTeamIds((ids) => ids.filter((x) => x !== id))} aria-label={`Remove ${teamName(id)}`}>
                              {teamName(id)} <span aria-hidden="true">×</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                {players.length > 0 && (
                  <fieldset>
                    <legend className={label}>Players ({playerIds.length})</legend>
                    <div className="grid max-h-56 gap-x-3 overflow-y-auto sm:grid-cols-2">
                      {players.map((p) => (
                        <label key={`${p.team_id}-${p.id}`} className="flex min-h-10 items-center gap-2 text-sm">
                          <input type="checkbox" className="size-5" checked={playerIds.includes(p.id)} onChange={(e) => setPlayerIds((ids) => (e.target.checked ? [...ids, p.id].slice(0, 30) : ids.filter((x) => x !== p.id)))} />
                          {p.name}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                <div>
                  <label className={label} htmlFor="p-cat">Category</label>
                  <select id="p-cat" className={selectCls} value={currentCategory} onChange={(e) => setCategory(e.target.value)}>
                    {categories.map(([v, l]) => (
                      <option key={v} value={v}>{l}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={label} htmlFor="p-credit">Credit</label>
                  <input id="p-credit" className={inputCls} maxLength={120} placeholder="Filmmaker or photographer" value={credit} onChange={(e) => setCredit(e.target.value)} />
                </div>
              </div>
            </details>
          </div>
        </Card>

        <Card>
          <div className="space-y-3">
            <div>
              <label className={label} htmlFor="p-consent">Who appears?</label>
              <select id="p-consent" className={selectCls} value={consent} onChange={(e) => setConsent(e.target.value)}>
                <option value="" disabled>Choose one</option>
                {CONSENT_OPTIONS.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" className="size-5 shrink-0 accent-brand-700" checked={rights} onChange={(e) => setRights(e.target.checked)} />
              I have the right to publish this, including any music.
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" className="size-5 shrink-0 accent-brand-700" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
              Pin to the top of the Media Centre
            </label>
          </div>
        </Card>
      </div>

      <div className="min-w-0">
        <div className="xl:sticky xl:top-20">
          <h2 id="preview" className="mb-2 scroll-mt-20 text-sm font-bold">Preview</h2>
          {/* Links do nothing here, so a tap cannot leave the form. */}
          <div className="px-3 sm:px-0" onClickCapture={(e) => (e.target as Element).closest("a") && e.preventDefault()}>
            <MediaPost
              key={preview.video?.src ?? preview.videoId ?? kind}
              item={preview}
              team={publisher === "TEAM" && team ? asTeam(team) : null}
              tagged={publisher === "PLATFORM" ? teamIds.flatMap((id) => ctx.teams.filter((t) => t.id === id).map(asTeam)) : []}
              match={match?.label ?? null}
            />
          </div>
        </div>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur xl:col-span-2 xl:mx-0 xl:px-0">
        {tried && missing.length > 0 && (
          <p role="alert" className="mb-2 text-sm font-semibold text-loss">
            Before publishing: {missing.join(", ")}.
          </p>
        )}
        {message && (
          <p role={message.ok ? "status" : "alert"} className={`mb-2 text-sm font-semibold ${message.ok ? "text-win" : "text-loss"}`}>
            {message.text}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${btn.primary} flex-1 sm:flex-none`} disabled={pending || busy} onClick={() => save(true)}>
            {pending ? "Working…" : video.progress !== null ? `Uploading ${Math.round(video.progress * 100)}%` : live ? "Update live post" : "Publish"}
          </button>
          {!live && (
            <button type="button" className={btn.secondary} disabled={pending || busy} onClick={() => save(false)}>
              Save draft
            </button>
          )}
          <a href="#preview" className={`${btn.secondary} xl:hidden`}>Preview</a>
          {live && item && (
            <ConfirmAction
              action={reviewMedia}
              hidden={{ id: item.id, action: "UNPUBLISH" }}
              trigger="Unpublish"
              title="Take this post off the site?"
              body="Its public files are deleted. The post stays here, and you can publish it again at any time."
              confirmLabel="Unpublish"
            />
          )}
          {item && !live && (
            <button
              type="button"
              className={btn.ghost}
              disabled={pending}
              onClick={() => {
                if (!confirm("Delete this post and its files? This cannot be undone.")) return;
                start(async () => {
                  const res = await deleteMediaItem(item.id);
                  if (res?.ok) router.replace("/admin/media?status=OFFICIAL");
                  else setMessage({ ok: false, text: res?.error ?? "Could not delete." });
                });
              }}
            >
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
