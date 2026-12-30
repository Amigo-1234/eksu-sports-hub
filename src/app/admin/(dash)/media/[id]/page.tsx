import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MediaEditor } from "@/components/media/MediaEditor";
import { FileVideo, VideoPlayer } from "@/components/media/VideoPlayer";
import { CaptionButton } from "@/components/admin/CaptionStudio";
import { PostComposer } from "@/components/admin/PostComposer";
import { PublishForm, PurgeForm, ReviewForm, ToNewsForm } from "@/components/admin/MediaForms";
import { Badge, Card, PageTitle } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/permissions";
import { formatWatDateTime } from "@/lib/admin/time";
import { categoryLabel, CONSENT_OPTIONS, MEDIA_KIND_LABEL, MEDIA_STATUS_LABEL, MEDIA_VIDEO_BUCKET, reviewActions } from "@/lib/media/core";
import { deskContext, getMediaItem, signedUrls } from "@/lib/media/desk-data";

export const metadata: Metadata = { title: "Review media" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ReviewMedia({ params }: PageProps<"/admin/media/[id]">) {
  const admin = await requireAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [item, ctx] = await Promise.all([getMediaItem(id), deskContext()]);
  if (!item) notFound();
  const urls = await signedUrls(item.photos.flatMap((p) => [p.thumb, p.path]));
  const videoUrl = item.video_file ? (await signedUrls([item.video_file.path], 3600, MEDIA_VIDEO_BUCKET))[item.video_file.path] : undefined;
  // Administrators' own posts open in the composer; submissions from representatives go through review.
  const own = item.kind !== "STORY" && (item.publisher === "PLATFORM" || item.created_by === admin.id) && !["REJECTED", "REMOVED"].includes(item.status);
  const actions = reviewActions(item.status, item.kind);
  const consent = CONSENT_OPTIONS.find(([v]) => v === item.people_consent)?.[1];
  const minors = item.people_consent === "MINORS_GUARDIAN_CONSENT";

  return (
    <>
      <PageTitle
        back={own ? { href: "/admin/media?status=OFFICIAL", label: "My official posts" } : { href: "/admin/media", label: "Media Centre" }}
        title={item.title || "Untitled"}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={item.status === "PUBLISHED" ? "ok" : item.status === "CHANGES_REQUESTED" ? "warn" : item.status === "REJECTED" || item.status === "REMOVED" ? "bad" : "brand"}>
              {MEDIA_STATUS_LABEL[item.status]}
            </Badge>
            {MEDIA_KIND_LABEL[item.kind]} · {categoryLabel(item.category)}
            {item.status === "PUBLISHED" && item.slug && (
              <Link href={`/media/${item.slug}`} className="font-bold text-brand-700 underline">
                View live
              </Link>
            )}
          </span>
        }
      />
      {own ? <PostComposer key={item.id} ctx={ctx} userId={admin.id} item={item} previews={urls} videoUrl={videoUrl} /> : (
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-6">
          <Card title="Preview">
            {videoUrl && item.video_file ? (
              <FileVideo video={{ src: videoUrl, width: item.video_file.width, height: item.video_file.height }} poster={item.photos[0] ? { src: urls[item.photos[0].path], alt: "" } : null} title={item.title} />
            ) : item.kind === "VIDEO" && item.video_id ? (
              <VideoPlayer provider={item.video_provider} videoId={item.video_id} title={item.title} />
            ) : item.photos.length > 0 ? (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {item.photos.map((p) => (
                  <li key={p.path} className="space-y-1">
                    <a href={urls[p.path]} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg bg-subtle">
                      {/* eslint-disable-next-line @next/next/no-img-element -- signed private preview */}
                      <img src={urls[p.thumb]} alt={p.alt || p.caption || ""} width={p.width} height={p.height} className="aspect-[4/3] w-full object-cover" loading="lazy" />
                    </a>
                    {p.caption && <p className="text-xs text-ink-muted">{p.caption}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-muted">No photos.</p>
            )}
            {item.description && <p className="mt-4 text-sm whitespace-pre-line">{item.description}</p>}
            {item.body && (
              <div className="mt-4 rounded-lg border border-line bg-subtle p-3">
                <p className="mb-1 text-xs font-bold text-ink-muted uppercase">Contributor&apos;s notes (not public)</p>
                <p className="text-sm whitespace-pre-line">{item.body}</p>
              </div>
            )}
          </Card>
          <Card title="Edit details" description="Fix titles, captions, links and tags before publishing. Changes are logged.">
            <MediaEditor kind={item.kind} ctx={ctx} userId={admin.id} isAdmin item={item} previews={urls} backHref="/admin/media" />
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Decision">
            <div className="space-y-5">
              <ReviewForm id={item.id} actions={actions} />
              {actions.includes("PUBLISH") && <PublishForm id={item.id} kind={item.kind} />}
              {!item.news_post_id && !["DRAFT", "REJECTED", "REMOVED"].includes(item.status) && (item.kind === "STORY" || item.photos.length > 0) && <ToNewsForm id={item.id} />}
              {item.news_post_id && (
                <Link href={`/admin/news/${item.news_post_id}`} className="block text-sm font-bold text-brand-700 underline">
                  Open the news draft
                </Link>
              )}
              {(item.status === "REJECTED" || item.status === "REMOVED") && item.photos.length > 0 && <PurgeForm id={item.id} />}
            </div>
          </Card>
          {item.kind !== "STORY" && !["REJECTED", "REMOVED"].includes(item.status) && (
            <Card title="Captions" description="Built from the saved title, description, match and teams.">
              <CaptionButton source={{ type: "media", id: item.id }} label={item.kind === "VIDEO" ? "Write description" : "Write caption"} />
            </Card>
          )}
          <Card title="Checks">
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-xs font-bold text-ink-muted uppercase">Submitted by</dt>
                <dd>{item.created_by_name ?? "Unknown"}{item.team_name ? ` · ${item.team_name}` : ""}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-ink-muted uppercase">Rights confirmed</dt>
                <dd>{item.rights_confirmed_at ? formatWatDateTime(item.rights_confirmed_at) : <span className="text-loss">No</span>}</dd>
              </div>
              {item.kind !== "STORY" && (
                <div>
                  <dt className="text-xs font-bold text-ink-muted uppercase">People shown</dt>
                  <dd className={minors ? "font-semibold text-warn" : ""}>{consent ?? <span className="text-loss">Not stated</span>}</dd>
                </div>
              )}
              {item.credit && (
                <div>
                  <dt className="text-xs font-bold text-ink-muted uppercase">Credit</dt>
                  <dd>{item.credit}</dd>
                </div>
              )}
              {item.match_label && (
                <div>
                  <dt className="text-xs font-bold text-ink-muted uppercase">Match</dt>
                  <dd>{item.match_label}</dd>
                </div>
              )}
              {item.competition_name && (
                <div>
                  <dt className="text-xs font-bold text-ink-muted uppercase">Competition</dt>
                  <dd>{item.competition_name}</dd>
                </div>
              )}
              {item.players.length > 0 && (
                <div>
                  <dt className="text-xs font-bold text-ink-muted uppercase">Players</dt>
                  <dd>{item.players.map((p) => p.name).join(", ")}</dd>
                </div>
              )}
              {item.approved_by_name && (
                <div>
                  <dt className="text-xs font-bold text-ink-muted uppercase">Approved by</dt>
                  <dd>{item.approved_by_name}</dd>
                </div>
              )}
              {item.published_by_name && (
                <div>
                  <dt className="text-xs font-bold text-ink-muted uppercase">Published by</dt>
                  <dd>{item.published_by_name}{item.published_at ? ` · ${formatWatDateTime(item.published_at)}` : ""}</dd>
                </div>
              )}
            </dl>
            {item.kind === "VIDEO" && <p className="mt-3 text-xs text-ink-muted">Check the video plays, belongs to the team&apos;s channel and contains nothing private before publishing.</p>}
          </Card>
          <Card title="History">
            <ol className="space-y-2 text-sm">
              {item.events.map((e, n) => (
                <li key={n}>
                  <span className="font-semibold">{e.action.replaceAll("_", " ").toLowerCase()}</span>
                  <span className="text-ink-muted"> · {e.actor ?? "System"} · {formatWatDateTime(e.at)}</span>
                  {e.note && <span className="block text-ink-muted">{e.note}</span>}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
      )}
    </>
  );
}
