# Media Centre & team media representatives

Phase 3 (Dec 2026). Public **Media Centre** (`/media`) for videos and photo
galleries. Team **media representatives** submit content; administrators review
and publish it. One CMS: story proposals flow into the existing newsroom
(`news_posts`) as drafts.

## Roles

| Role | Can | Cannot |
| --- | --- | --- |
| `ADMIN` | Everything: review, edit, approve, publish, unpublish, remove, send to newsroom, invite/assign/suspend/revoke representatives, submit for any team. | — |
| `MEDIA` (new) | Sign in at `/media-desk`; create drafts and submit photos, YouTube videos and story notes **for assigned teams only**; see their own submissions, status and editor feedback; revise when changes are requested; delete their own drafts. | Publish anything; see other people's or other teams' submissions; open `/admin` or `/op`. `private.is_staff` lists ADMIN/MANAGER/OPERATOR by name, so MEDIA gains no staff access. |

No public sign-up. Admins invite at **Admin → Media Centre → Media
representatives** (one-time password link, same flow as staff). Suspending a
rep blocks sign-in (auth ban + `profiles.deactivated_at`, which
`private.has_role` checks); revoking removes the role and every team
assignment. History (`media_rep_teams.revoked_at`) is kept.

## Data (migrations `20261223120000_media_centre.sql`, `20261223120100_media_centre_rpcs.sql`)

Additive only. New: role `MEDIA`; tables `media_rep_teams`, `media_items`,
`media_item_events`; column `news_posts.credit` (contributor credit on
stories); buckets `media-uploads` (private) and `media-public` (public).

`media_items.status`: `DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED → PUBLISHED`,
with `CHANGES_REQUESTED` (back to the rep), `REJECTED`, `REMOVED`.
`UNPUBLISH` returns a published item to `APPROVED`. Every transition is
written to `media_item_events` (shown to the rep) and, for editorial
decisions, to `audit_log` (`MEDIA_*`).

RLS: the public may `SELECT` published rows only, and only public columns
(column-level grant: no private upload paths, notes, feedback or uploader).
All writes and private reads go through `SECURITY DEFINER` RPCs that check the
caller:

* rep/admin — `media_save`, `media_delete`, `media_rep_context`, `media_get`, `media_my_items`
* admin — `admin_media_list`, `admin_media_review`, `admin_media_publish`,
  `admin_media_to_news`, `admin_media_purge`, `admin_media_orphans`,
  `admin_media_assign`, `admin_media_unassign`, `admin_media_reps`

Limits enforced in Postgres: 40 photos per item, 30 tagged players (squad of
the selected team only, for reps), 50 open drafts, 25 submissions per day,
400 uploaded files per day; a video can only be published once (unique index).

## Storage

* Photos are compressed **in the browser** (canvas: longest edge 2048 px +
  640 px thumbnail, JPEG). Re-encoding strips EXIF (GPS, device). Name =
  SHA-256 of the original → the same photo is stored once.
* Uploaded **directly to Supabase Storage** with the rep's own session (XHR
  with progress). Never through Render, never in Git.
* Path `media-uploads/<team id>/<uploader id>/<hash>(-t).jpg`. Storage
  policy (`private.media_can_upload`) checks the role, the uploader folder,
  the team assignment and the daily limit. Read: uploader or admin only;
  previews use short-lived signed URLs.
* On publish the server copies the files (storage-side copy) to
  `media-public/items/<item id>/`; unpublish/remove deletes the public copies.
  "Delete files" on rejected/removed items and "Delete unused uploads"
  (older than 2 days, never saved) free space.
* Images are served as plain `<img>` from the Supabase CDN: no Supabase image
  transformations, no Render image optimisation (both would add cost/CPU).

Cost: Supabase Pro already includes 100 GB storage + 250 GB egress; current
media use is a few MB. A 40-photo gallery is roughly 25–40 MB (full + thumbs,
private + public copy). No new paid service.

## Video

YouTube embeds only (first release). `src/lib/media/core.ts` →
`VIDEO_PROVIDERS` (parse / embed / thumbnail / watch URL). To add a provider,
add an entry there and allow it in the `media_items.video_provider` check.
Links are parsed strictly (known YouTube hosts, 11-character id); everything
else is refused. The player is a click-to-load facade on
`youtube-nocookie.com` (no third-party scripts or cookies until play).

### Playback rules (`components/media/VideoPlayer.tsx`, `autoplay.tsx`)

* Only a thumbnail loads until a video is played.
* One video at a time; a video that leaves the screen is removed, and continues
  from the same place when played again.
* Silent autoplay is limited to computers whose browser reports a fast,
  unmetered connection, with Data Saver and "reduce motion" off, after 1.2 s in
  view, and can be switched off on the page. Phones never autoplay: a YouTube
  player costs about 1 MB before the first second of video.
* iPhone: Safari may ask for a second tap on YouTube's own button before
  playing with sound. That is Apple's rule for embedded players.

### Photos

Galleries keep each photo's own proportions and use the 640 px copies. Large
slots and the viewer use resized copies (`next/image`, bucket `media-public`),
never the 2048 px file; the viewer loads the photo on screen and its neighbours.

## Public pages

* `/media` — a feed of posts (crest, official team name, date, photos or video,
  caption, match and competition), All / Videos / Photos, competition and team
  filters, featured item first, 10 per page. `/media/[slug]` — player or gallery with lightbox,
  team/match/competition/player links, credit, related media, `VideoObject` /
  `ImageGallery` JSON-LD, canonical URL, Open Graph. Both in the sitemap.
* "Photos & videos" sections on team, match, player and competition pages
  (`MediaSection`), from the same published row (no duplicates).
* Nav: "Media" in the desktop menu; the News tab covers `/media` on mobile.
* Reads are anonymous, cached 2 min, invalidated on every editorial action
  (tag `media-centre`). No polling.

## Workflows

**Rep:** `/media-desk` → *Submit Photos / Video / Story* → choose team,
optional match/competition, category, title, captions, players → consent
("who appears") + rights confirmation → *Submit for review* (or *Save draft*).
Feedback appears on the dashboard; edit and resubmit.

**Admin:** Dashboard "To do" → *Media submissions to review* →
`/admin/media/[id]`: preview, checks (rights, consent — under-18s flagged),
edit details, then *Approve* / *Request changes* / *Reject* (notes go to the
rep) / *Publish* (optionally featured) / *Create news draft* (stories and
photo notes → `news_posts` draft credited to the contributor; AI/editorial
review still required before publishing) / *Unpublish* / *Remove*.

## Tests

`npm run test:media` (link parsing incl. malicious URLs, upload/public paths,
resizing, slugs, status machine). Database access control was checked with a
rolled-back transaction: rep cannot save, upload or tag for another team, cannot
edit after submitting, cannot read private columns, approve or publish;
anonymous users see published rows only; suspended reps are refused; double
publish is refused.
