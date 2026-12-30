import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { CaptionButton } from "@/components/admin/CaptionStudio";
import { LazyMatchStudio } from "@/components/admin/graphics/LazyStudio";
import { Badge, btn, Card, Empty, PageTitle } from "@/components/admin/ui";
import { createMatchAnnouncement } from "@/lib/admin/actions/announcements";
import { createMatchDraft } from "@/lib/admin/actions/news";
import { adminDb } from "@/lib/admin/data/db";
import { competitionLine } from "@/lib/graphics/match-graphic";
import { matchRecord } from "@/lib/graphics/server";
import { scoreLine, scorerLines } from "@/lib/ai/content";

export const metadata: Metadata = { title: "Prepare matchday content" };

const STATE = { SCHEDULED: "Scheduled", NO_RESULT: "No result yet", LIVE: "Being played", HALF_TIME: "Half-time", FULL_TIME: "Full time", POSTPONED: "Postponed", CANCELLED: "Cancelled", ABANDONED: "Abandoned" } as const;

/**
 * One match, every output: graphic, caption, story, announcement card and media
 * post, all from the same record. Each opens its existing editor; nothing on
 * this page publishes.
 */
export default async function MatchContentPage({ params, searchParams }: PageProps<"/admin/matches/[id]/content">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { db } = await adminDb();
  const wanted = (await searchParams).graphic;
  const [record, posts] = await Promise.all([
    matchRecord(id),
    db.from("news_posts").select("id, title, status").eq("match_id", id).neq("status", "ARCHIVED").order("updated_at", { ascending: false }).limit(5),
  ]);
  const back = { href: `/admin/matches/${id}`, label: "Match" };
  if (!record) {
    return (
      <>
        <PageTitle title="Prepare matchday content" back={back} />
        <Card>
          <Empty title="This match is not public">Content can be prepared once the match is on the site.</Empty>
        </Card>
      </>
    );
  }
  const f = record.match.facts;
  const c = competitionLine(f);
  const stories = (posts.data ?? []) as { id: string; title: string; status: string }[];
  const kind = f.status === "FULL_TIME" ? "report" : f.status === "SCHEDULED" ? "preview" : null;
  const scorers = scorerLines(f);

  return (
    <>
      <PageTitle title="Prepare matchday content" back={back} description="Everything below is filled from the official record. Nothing is published until you do it yourself." />
      <div className="space-y-6">
        <Card title={scoreLine(f)} description={`${c.name}${c.round ? ` · ${c.round}` : ""} · ${f.date}, ${f.kickoff}${f.venue ? ` · ${f.venue}` : ""}`}>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Badge>{f.walkover ? "Walkover" : STATE[f.status]}</Badge>
            {f.status === "HALF_TIME" && f.halfTime && <span className="font-semibold">Half-time score {f.halfTime.home}–{f.halfTime.away}</span>}
            {scorers.map((s) => <span key={s}>{s}</span>)}
            <Link href={`/admin/matches/${id}`} className="font-semibold text-brand-700 underline">
              Correct the match
            </Link>
          </div>
        </Card>

        <Card title="1. Graphics" id="graphic">
          <LazyMatchStudio initial={record} start={wanted === "home" || wanted === "away" || (wanted === "potm" && f.status === "FULL_TIME") ? wanted : "match"} />
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="2. Caption" description="For WhatsApp, Instagram, X and Facebook. Copy it and post it yourself.">
            <CaptionButton source={{ type: "match", id }} className={btn.primary} />
          </Card>

          <Card title="3. News story" description={kind ? "Saved as a draft. Check it, add photos and publish." : "A story can be started before the match or after full time."}>
            {stories.length > 0 && (
              <ul className="mb-3 divide-y divide-line border-y border-line">
                {stories.map((s) => (
                  <li key={s.id}>
                    <Link href={`/admin/news/${s.id}`} className="flex min-h-11 items-center gap-2 py-2 text-sm hover:bg-subtle">
                      <span className="min-w-0 flex-1 font-semibold break-words">{s.title}</span>
                      <Badge tone={s.status === "PUBLISHED" ? "ok" : "warn"}>{s.status === "PUBLISHED" ? "Published" : "Draft"}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {kind && (
              <ActionForm action={createMatchDraft}>
                <input type="hidden" name="match_id" value={id} />
                <input type="hidden" name="kind" value={kind} />
                <Submit className={stories.length ? btn.secondary : btn.primary} pendingLabel="Building draft…">
                  {stories.length ? "Create another draft" : kind === "report" ? "Create match report draft" : "Create match preview draft"}
                </Submit>
              </ActionForm>
            )}
          </Card>

          <Card title="4. Announcement card" description="Opens a new card with the details filled in. Edit it, then download or print it.">
            <ActionForm action={createMatchAnnouncement}>
              <input type="hidden" name="match_id" value={id} />
              <Submit className={btn.primary} pendingLabel="Creating card…">
                Create announcement card
              </Submit>
            </ActionForm>
          </Card>

          <Card title="5. Photos or video" description="Opens the media form with this match chosen. “Help me write” there suggests the title and description.">
            <Link href={`/admin/media/new?match=${id}`} className={btn.primary}>
              Add media for this match
            </Link>
          </Card>
        </div>
      </div>
    </>
  );
}
