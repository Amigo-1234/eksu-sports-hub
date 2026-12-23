import type { Metadata } from "next";
import Link from "next/link";
import { contributorStatus, MEDIA_KIND_LABEL, type MediaStatus } from "@/lib/media/core";
import { deskContext, myItems, signedUrls } from "@/lib/media/desk-data";
import { requireMediaDesk } from "@/lib/media/session";

export const metadata: Metadata = { title: "My submissions" };

const TONE = {
  muted: "bg-subtle text-ink-muted",
  brand: "bg-brand-50 text-brand-700",
  warn: "bg-warn-soft text-warn",
  ok: "bg-win/10 text-win",
  bad: "bg-live-soft text-loss",
} as const;

const GROUPS: { title: string; statuses: MediaStatus[] }[] = [
  { title: "Needs your attention", statuses: ["CHANGES_REQUESTED"] },
  { title: "Drafts", statuses: ["DRAFT"] },
  { title: "With the editors", statuses: ["SUBMITTED", "UNDER_REVIEW", "APPROVED"] },
  { title: "Published", statuses: ["PUBLISHED"] },
  { title: "Closed", statuses: ["REJECTED", "REMOVED"] },
];

export default async function MediaDeskHome() {
  const { isAdmin } = await requireMediaDesk();
  const [ctx, items] = await Promise.all([deskContext(), myItems()]);
  const thumbs = await signedUrls(items.map((i) => i.cover ?? "").filter(Boolean), 1800);
  const teamName = new Map(ctx.teams.map((t) => [t.id, t.short_name || t.name]));

  return (
    <div className="space-y-6">
      <section>
        <p className="text-xs font-bold tracking-widest text-ink-muted uppercase">{isAdmin ? "Administrator" : ctx.teams.length === 1 ? "Team media" : "Your teams"}</p>
        <h1 className="font-display text-3xl leading-tight font-extrabold uppercase">
          {isAdmin ? "All teams" : ctx.teams.map((t) => t.name).join(" · ") || "No team assigned"}
        </h1>
        {!isAdmin && ctx.teams.length === 0 && (
          <p className="mt-2 rounded-lg border border-warn/40 bg-warn-soft p-3 text-sm text-warn">No team is assigned to your account yet. Ask an administrator to assign one.</p>
        )}
      </section>

      {(isAdmin || ctx.teams.length > 0) && (
        <nav aria-label="Submit" className="grid grid-cols-3 gap-2">
          {(["PHOTOS", "VIDEO", "STORY"] as const).map((k) => (
            <Link key={k} href={`/media-desk/new?kind=${k}`} className="flex min-h-20 flex-col items-center justify-center rounded-xl border-2 border-ink bg-surface px-2 text-center">
              <span className="text-xs font-semibold text-ink-muted">Submit</span>
              <span className="font-display text-xl leading-none font-extrabold uppercase">{MEDIA_KIND_LABEL[k]}</span>
            </Link>
          ))}
        </nav>
      )}

      {items.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-4 text-sm text-ink-muted">
          Nothing submitted yet. Photos and videos you submit go to the editors first; nothing appears on the site until they publish it.
        </p>
      ) : (
        GROUPS.map((g) => {
          const list = items.filter((i) => g.statuses.includes(i.status));
          if (list.length === 0) return null;
          return (
            <section key={g.title} aria-labelledby={`g-${g.statuses[0]}`}>
              <h2 id={`g-${g.statuses[0]}`} className="mb-2 font-display text-lg font-extrabold tracking-wide uppercase">
                {g.title} <span className="text-ink-muted">({list.length})</span>
              </h2>
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
                {list.map((i) => {
                  const st = contributorStatus(i.status);
                  const cover = i.video_id ? `https://i.ytimg.com/vi/${i.video_id}/mqdefault.jpg` : i.cover ? thumbs[i.cover] : null;
                  return (
                    <li key={i.id}>
                      <Link href={i.status === "PUBLISHED" && i.slug ? `/media/${i.slug}` : `/media-desk/${i.id}`} className="flex items-center gap-3 p-3 hover:bg-subtle">
                        <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-md bg-subtle text-[10px] font-bold text-ink-faint uppercase">
                          {/* eslint-disable-next-line @next/next/no-img-element -- signed preview */}
                          {cover ? <img src={cover} alt="" className="size-full object-cover" /> : MEDIA_KIND_LABEL[i.kind]}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{i.title || "Untitled"}</span>
                          <span className="block text-xs text-ink-muted">
                            {MEDIA_KIND_LABEL[i.kind]}
                            {i.kind === "PHOTOS" ? ` · ${i.photos} photo${i.photos === 1 ? "" : "s"}` : ""}
                            {i.team_id && teamName.get(i.team_id) ? ` · ${teamName.get(i.team_id)}` : ""}
                          </span>
                          {i.feedback && (i.status === "CHANGES_REQUESTED" || i.status === "REJECTED") && (
                            <span className="mt-1 block line-clamp-2 text-xs text-warn">Editor: {i.feedback}</span>
                          )}
                        </span>
                        <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-bold ${TONE[st.tone]}`}>{st.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}
      <p className="text-xs text-ink-muted">
        Guidelines: submit only media you took or may share, with accurate captions. No invented results, scorers or quotes. Under-18s need a parent or guardian&apos;s consent.
      </p>
    </div>
  );
}
