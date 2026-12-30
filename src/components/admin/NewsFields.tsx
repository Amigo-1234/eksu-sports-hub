import { toWatInput } from "@/lib/admin/time";
import { NEWS_CATEGORIES } from "@/lib/news/feed";
import type { AdminNewsPost, NewsMatchOption, NewsRefOption } from "@/lib/admin/data/news";
import { AiFieldTools, NewsAiProvider, NewsAssistantPanel, type AiStatus } from "./NewsAssistant";
import { NewsPhotos, NewsPhotosProvider } from "./NewsPhotos";
import { Check, Field, inputCls, selectCls } from "./ui";

const fold = "rounded-lg border border-line bg-surface [&[open]>summary]:mb-3";
const foldSummary = "cursor-pointer list-none px-3 py-3 text-sm font-bold marker:hidden [&::-webkit-details-marker]:hidden";

/**
 * Fields shared by "New story" and "Edit story". Simple order for phones:
 * photos → Write with AI (what happened + match) → the story → folded extras
 * (links, search & sharing) → publishing. The AI only fills these fields;
 * nothing is saved until Save draft / Publish.
 */
export function NewsFields({
  post,
  matches,
  refs,
  ai,
  playerId,
}: {
  post?: AdminNewsPost;
  matches: NewsMatchOption[];
  refs: { teams: NewsRefOption[]; competitions: NewsRefOption[]; players: NewsRefOption[] };
  ai: AiStatus;
  /** Opens the player spotlight with this player chosen. */
  playerId?: string;
}) {
  const sc = post?.id ?? "new";
  const linkedMissing = post?.match_id && !matches.some((m) => m.id === post.match_id);
  const hasLinks = Boolean(post?.team_ids?.length || post?.player_ids?.length || post?.competition_id);
  const matchField = (
    <Field scope={sc} label="Match (optional)" hint="Pick the game and the AI uses the official teams, date, score and scorers.">
      <select name="match_id" defaultValue={post?.match_id ?? ""} className={selectCls}>
        <option value="">No match</option>
        {linkedMissing && <option value={post.match_id!}>Current linked match</option>}
        {matches.map((m) => (
          <option key={m.id} value={m.id}>{m.label}</option>
        ))}
      </select>
    </Field>
  );
  return (
    <NewsPhotosProvider initial={post?.images ?? []}>
      <NewsAiProvider status={ai} storageKey={sc}>
        <div className="grid gap-4">
          {post && <input type="hidden" name="id" value={post.id} />}
          <NewsPhotos slugHint={post?.slug ?? "draft"} />

          <NewsAssistantPanel matchField={matchField} players={refs.players} playerId={playerId} />

          <div>
            <Field scope={sc} label="Headline">
              <input name="title" required minLength={3} maxLength={140} defaultValue={post?.title} placeholder="Galacticos beat Telu FC in NLO Cup opener" className={inputCls} />
            </Field>
            <AiFieldTools field="title" />
          </div>
          <div>
            <Field scope={sc} label="Summary" hint="One or two sentences for lists and link previews.">
              <textarea name="summary" rows={2} maxLength={300} defaultValue={post?.summary} className={`${inputCls} h-auto py-2`} />
            </Field>
            <AiFieldTools field="summary" />
          </div>
          <div>
            <Field scope={sc} label="Story" hint="Leave a blank line between paragraphs.">
              <textarea name="body" rows={14} maxLength={20000} defaultValue={post?.body} className={`${inputCls} h-auto py-2 leading-relaxed`} />
            </Field>
            <AiFieldTools field="body" />
          </div>
          <Field scope={sc} label="Category">
            <select name="category" defaultValue={post?.category ?? "UPDATE"} className={selectCls}>
              {Object.entries(NEWS_CATEGORIES).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </Field>

          <details className={fold} open={hasLinks}>
            <summary className={foldSummary}>＋ Teams, players &amp; competition <span className="font-normal text-ink-muted">(optional — the AI fills some)</span></summary>
            <div className="grid gap-4 px-3 pb-3 sm:grid-cols-2">
              <Field scope={sc} label="Teams in this story" hint="The story also shows on these team pages. Tap or Ctrl/⌘-click to pick several (max 10).">
                <select name="team_ids" multiple size={6} defaultValue={post?.team_ids ?? []} className={`${inputCls} h-auto py-1`}>
                  {refs.teams.map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </Field>
              <Field scope={sc} label="Players in this story" hint="Max 20. Only these names are given to the AI; it never names people from photos.">
                <select name="player_ids" multiple size={6} defaultValue={post?.player_ids ?? []} className={`${inputCls} h-auto py-1`}>
                  {refs.players.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </Field>
              <Field scope={sc} label="Competition" hint="The story also shows on the competition's News tab.">
                <select name="competition_id" defaultValue={post?.competition_id ?? ""} className={selectCls}>
                  <option value="">No competition</option>
                  {refs.competitions.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </Field>
              <Field scope={sc} label="Type" hint="Shown so readers can tell reporting from opinion.">
                <select name="kind" defaultValue={post?.kind ?? "report"} className={selectCls}>
                  <option value="report">Report (facts)</option>
                  <option value="opinion">Opinion</option>
                </select>
              </Field>
            </div>
          </details>

          <details className={fold}>
            <summary className={foldSummary}>＋ Search &amp; sharing <span className="font-normal text-ink-muted">(optional — the AI fills these)</span></summary>
            <div className="grid gap-4 px-3 pb-3 sm:grid-cols-2">
              <Field scope={sc} label="SEO title" hint="Max 70. Used by Google and link previews instead of the headline.">
                <input name="seo_title" maxLength={70} defaultValue={post?.seo_title ?? ""} className={inputCls} />
              </Field>
              <Field scope={sc} label="Meta description" hint="Max 160. Used instead of the summary in search results.">
                <textarea name="seo_description" rows={2} maxLength={160} defaultValue={post?.seo_description ?? ""} className={`${inputCls} h-auto py-2`} />
              </Field>
              <Field scope={sc} label="Web address" hint={post ? "Changing it breaks links already shared." : "Made from the headline if left empty."}>
                <input name="slug" maxLength={90} defaultValue={post?.slug} placeholder="galacticos-beat-telu-fc" className={`${inputCls} font-mono`} />
              </Field>
            </div>
          </details>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field scope={sc} label="Publish time (WAT)" hint="Leave empty to publish now. A future time schedules it.">
              <input type="datetime-local" name="published_at" defaultValue={toWatInput(post?.published_at)} className={inputCls} />
            </Field>
            <div className="flex items-end">
              <Check name="pinned" label="Featured story" defaultChecked={post?.pinned} hint="Leads Sports News on the home page." />
            </div>
          </div>
        </div>
      </NewsAiProvider>
    </NewsPhotosProvider>
  );
}
