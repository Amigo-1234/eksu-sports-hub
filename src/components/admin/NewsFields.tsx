import { toWatInput } from "@/lib/admin/time";
import { NEWS_CATEGORIES } from "@/lib/news/feed";
import type { AdminNewsPost, NewsMatchOption, NewsRefOption } from "@/lib/admin/data/news";
import { AiFieldTools, NewsAiProvider, NewsAssistantPanel, type AiStatus } from "./NewsAssistant";
import { NewsPhotos, NewsPhotosProvider } from "./NewsPhotos";
import { Check, Field, inputCls, selectCls } from "./ui";

/**
 * Fields shared by "New story" and "Edit story", in newsroom order:
 * photos → what the story is about → AI Newsroom → the story → SEO → publishing.
 * The AI only fills these fields; nothing is saved until Save draft / Publish.
 */
export function NewsFields({
  post,
  matches,
  refs,
  ai,
}: {
  post?: AdminNewsPost;
  matches: NewsMatchOption[];
  refs: { teams: NewsRefOption[]; competitions: NewsRefOption[]; players: NewsRefOption[] };
  ai: AiStatus;
}) {
  const sc = post?.id ?? "new";
  const linkedMissing = post?.match_id && !matches.some((m) => m.id === post.match_id);
  return (
    <NewsPhotosProvider initial={post?.images ?? []}>
      <NewsAiProvider status={ai} storageKey={sc}>
        <div className="grid gap-4">
          {post && <input type="hidden" name="id" value={post.id} />}
          <NewsPhotos slugHint={post?.slug ?? "draft"} />

          <fieldset className="grid gap-4 rounded-lg border border-line p-3">
            <legend className="px-1 text-sm font-bold">What the story is about</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field scope={sc} label="Linked match" hint="Adds a link to the match centre. The AI uses this match's official record (teams, date, venue, score, scorers).">
                <select name="match_id" defaultValue={post?.match_id ?? ""} className={selectCls}>
                  <option value="">No match</option>
                  {linkedMissing && <option value={post.match_id!}>Current linked match</option>}
                  {matches.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </Field>
              <Field scope={sc} label="Competition" hint="Optional — the story also appears on the competition's News tab.">
                <select name="competition_id" defaultValue={post?.competition_id ?? ""} className={selectCls}>
                  <option value="">No competition</option>
                  {refs.competitions.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </Field>
              <Field scope={sc} label="Teams in this story" hint="Optional — the story also appears on these team pages. Hold Ctrl/⌘ (or tap on a phone) to pick several (max 10).">
                <select name="team_ids" multiple size={6} defaultValue={post?.team_ids ?? []} className={`${inputCls} h-auto py-1`}>
                  {refs.teams.map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </Field>
              <Field scope={sc} label="Players in this story" hint="Optional (max 20). Only these names are given to the AI — it never names people from photos.">
                <select name="player_ids" multiple size={6} defaultValue={post?.player_ids ?? []} className={`${inputCls} h-auto py-1`}>
                  {refs.players.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </Field>
            </div>
          </fieldset>

          <NewsAssistantPanel />

          <div>
            <Field scope={sc} label="Headline">
              <input name="title" required minLength={3} maxLength={140} defaultValue={post?.title} placeholder="Civil 400L face Civil 500L in Wednesday friendly" className={inputCls} />
            </Field>
            <AiFieldTools field="title" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field scope={sc} label="Category">
              <select name="category" defaultValue={post?.category ?? "UPDATE"} className={selectCls}>
                {Object.entries(NEWS_CATEGORIES).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </Field>
            <Field scope={sc} label="Type" hint="Shown on the story so readers can tell reporting from opinion.">
              <select name="kind" defaultValue={post?.kind ?? "report"} className={selectCls}>
                <option value="report">Report (facts)</option>
                <option value="opinion">Opinion</option>
              </select>
            </Field>
          </div>
          <div>
            <Field scope={sc} label="Summary" hint="One or two sentences shown in lists and link previews (max 300 characters).">
              <textarea name="summary" rows={2} maxLength={300} defaultValue={post?.summary} className={`${inputCls} h-auto py-2`} />
            </Field>
            <AiFieldTools field="summary" />
          </div>
          <div>
            <Field scope={sc} label="Story" hint="Plain text. Leave a blank line between paragraphs. Stick to facts from the official match data — no invented quotes or statistics.">
              <textarea name="body" rows={14} maxLength={20000} defaultValue={post?.body} className={`${inputCls} h-auto py-2 leading-relaxed`} />
            </Field>
            <AiFieldTools field="body" />
          </div>

          <fieldset className="grid gap-4 rounded-lg border border-line p-3 sm:grid-cols-2">
            <legend className="px-1 text-sm font-bold">Search &amp; sharing</legend>
            <Field scope={sc} label="SEO title" hint="Optional (max 70). Used by search engines and link previews instead of the headline.">
              <input name="seo_title" maxLength={70} defaultValue={post?.seo_title ?? ""} className={inputCls} />
            </Field>
            <Field scope={sc} label="Meta description" hint="Optional (max 160). Used instead of the summary in search results and previews.">
              <textarea name="seo_description" rows={2} maxLength={160} defaultValue={post?.seo_description ?? ""} className={`${inputCls} h-auto py-2`} />
            </Field>
            <Field scope={sc} label="Web address" hint={post ? "Changing it breaks links already shared." : "Made from the headline if left empty."}>
              <input name="slug" maxLength={90} defaultValue={post?.slug} placeholder="civil-400l-v-civil-500l" className={`${inputCls} font-mono`} />
            </Field>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field scope={sc} label="Publish time (WAT)" hint="Leave empty to publish now. A future time schedules the story.">
              <input type="datetime-local" name="published_at" defaultValue={toWatInput(post?.published_at)} className={inputCls} />
            </Field>
            <div className="flex items-end">
              <Check name="pinned" label="Featured story" defaultChecked={post?.pinned} hint="Leads the Sports News section on the home page." />
            </div>
          </div>
        </div>
      </NewsAiProvider>
    </NewsPhotosProvider>
  );
}
