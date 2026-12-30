import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clip, DRAFT_SCHEMA, generatePrompt, mockDraft, parseDraft, slugify, SYSTEM_INSTRUCTION, type AiDraft, type AiRequest } from "./ai/core";
import { aiMode, callGemini, logUsage, personalDataAllowed, PER_DAY_SITE, startOfWatDay } from "@/lib/ai/gemini";
import { createMask, PLACEHOLDER_RULE, showJson, wrongWinner } from "@/lib/ai/content";
import { registeredNames } from "@/lib/ai/names";
import { loadCandidates, loadFacts, storyMatch } from "./ai/server";
import { hideRequest } from "./ai/privacy";

/*
 * Automatic full-time match reports.
 *
 * A few minutes after a real (non-demo) match reaches full time, write a factual
 * report from the official match record (score, goals with minutes, cards, subs)
 * and save it as a DRAFT in Admin → News, linked to the match, both teams and the
 * competition. Nothing is published automatically: an admin checks it, adds photos
 * if they like, and publishes in one tap.
 *
 * Runs in the background of the every-minute notification dispatch call, one match
 * at a time, never twice for the same match. Switch off with AUTO_MATCH_REPORTS=off.
 */

const SETTLE_MS = 3 * 60_000; // let the operator fix late corrections first
const WINDOW_MS = 36 * 3600_000; // only matches that finished in the last 36 hours
const RETRY_MS = 15 * 60_000;
const MAX_TRIES = 3;

/** Extra rules for unattended reports: nobody watched the match for us, so describe nothing beyond the record. */
const AUTO_NOTES =
  "This report is written automatically from the official match record; no reporter saw the match. Report ONLY what the verified facts state: the result, the competition, date and kick-off, and each recorded event with its minute and player. Do NOT describe the play, the tempo, chances, defending, pressure, momentum, atmosphere, the crowd or the weather, and do not say a half was goalless or tight unless the recorded events prove it. Do not name any player who is not in the recorded events. If few events are recorded, keep the story short and plain.";

let running = false;
const tries = new Map<string, { n: number; at: number }>();

export function autoReportsEnabled(): boolean {
  return (process.env.AUTO_MATCH_REPORTS ?? "on").trim().toLowerCase() !== "off" && aiMode() !== "off";
}

/** Fire-and-forget from the dispatch route: never blocks notifications, never throws. */
export function kickAutoReports(db: SupabaseClient): void {
  if (running || !autoReportsEnabled()) return;
  running = true;
  draftNextReport(db)
    .catch((e) => console.error("[auto-report] failed:", e instanceof Error ? e.message : e))
    .finally(() => {
      running = false;
    });
}

interface Finished {
  id: string;
  home_team_id: string;
  away_team_id: string;
  competition_id: string;
  finished_at: string | null;
  scheduled_at: string;
}

/** Finished matches that still need a report, oldest first. */
async function pending(db: SupabaseClient): Promise<Finished[]> {
  const now = Date.now();
  const { data, error } = await db
    .from("matches")
    .select("id, home_team_id, away_team_id, competition_id, finished_at, scheduled_at")
    .eq("status", "FT")
    .eq("is_demo", false)
    .gte("scheduled_at", new Date(now - WINDOW_MS - 6 * 3600_000).toISOString())
    .order("scheduled_at", { ascending: true })
    .limit(20);
  if (error) throw new Error(`matches: ${error.message}`);
  const done = (data ?? []) as Finished[];
  const ready = done.filter((m) => {
    const end = Date.parse(m.finished_at ?? m.scheduled_at);
    if (!(now - end >= SETTLE_MS && now - end <= WINDOW_MS)) return false;
    const t = tries.get(m.id);
    return !t || (t.n < MAX_TRIES && now - t.at >= RETRY_MS);
  });
  if (ready.length === 0) return [];
  const { data: posts, error: pe } = await db
    .from("news_posts")
    .select("match_id")
    .eq("category", "MATCH_REPORT")
    .in("match_id", ready.map((m) => m.id));
  if (pe) throw new Error(`news_posts: ${pe.message}`);
  const covered = new Set(((posts ?? []) as { match_id: string | null }[]).map((p) => p.match_id));
  return ready.filter((m) => !covered.has(m.id));
}

async function siteQuotaLeft(db: SupabaseClient): Promise<boolean> {
  const { count, error } = await db.from("news_ai_usage").select("id", { count: "exact", head: true }).gte("created_at", startOfWatDay());
  return !error && (count ?? 0) < PER_DAY_SITE;
}

async function draftNextReport(db: SupabaseClient): Promise<void> {
  const [m] = await pending(db);
  if (!m) return;
  if (!(await siteQuotaLeft(db))) return;
  tries.set(m.id, { n: (tries.get(m.id)?.n ?? 0) + 1, at: Date.now() });

  const input: { type: "REPORT"; length: "short" | "standard"; notes: string; photoCount: number } = {
    type: "REPORT",
    length: "standard",
    notes: AUTO_NOTES,
    photoCount: 0,
  };
  const req: AiRequest = {
    action: "generate",
    type: input.type,
    length: input.length,
    photos: [],
    notes: AUTO_NOTES,
    matchId: m.id,
    competitionId: m.competition_id,
    teamIds: [m.home_team_id, m.away_team_id],
    playerIds: [],
  };
  const facts = await loadFacts(req, db);
  if (!facts.match?.score) return;
  // Thin record (few or no logged events): a short, plain result story.
  if (facts.match.events.length < 3 || facts.match.goalsIncomplete || facts.match.timingUnreliable) input.length = "short";

  let draft: AiDraft;
  if (aiMode() === "mock") {
    draft = mockDraft(input, facts);
    await logUsage(db, { action: "generate", mock: true, ok: true, image_count: 0 });
  } else {
    const cand = await loadCandidates(db);
    // Names are hidden from Google unless the server is marked as paid; if the list cannot be read, nothing is sent.
    const paid = personalDataAllowed();
    const scorers = facts.match.events.flatMap((e) => e.match(/ — (.+?) \(/)?.[1] ?? []).filter((n) => !/not named/.test(n));
    const mask = createMask(scorers, paid ? [] : await registeredNames(db), !paid);
    const hidden = hideRequest(req, facts, mask);
    try {
      const out = await callGemini({ system: SYSTEM_INSTRUCTION + (mask.hidden() ? PLACEHOLDER_RULE : ""), prompt: generatePrompt(input, hidden.facts, cand), images: [], schema: DRAFT_SCHEMA, maxOutputTokens: 8192 });
      draft = parseDraft(showJson(out.text, mask), 0, cand);
      const match = await storyMatch(m.id);
      if (match && wrongWinner([draft.headline, draft.summary, draft.body].join("\n"), match)) throw new Error("BAD_OUTPUT");
      await logUsage(db, { action: "generate", mock: false, ok: true, image_count: 0, input_tokens: out.inputTokens, output_tokens: out.outputTokens, model: out.model });
    } catch (e) {
      await logUsage(db, { action: "generate", mock: false, ok: false, error_code: (e as { code?: string })?.code ?? "ERROR", image_count: 0 });
      throw e;
    }
  }
  if (!draft.headline.trim() || !draft.body.trim()) throw new Error("empty draft");

  const base = slugify(draft.slug || draft.headline, 80) || "match-report";
  const slug = `${base}-${m.id.slice(0, 6)}`.slice(0, 90).replace(/-+$/, "");
  const { error } = await db.from("news_posts").insert({
    slug,
    title: clip(draft.headline, 140),
    summary: clip(draft.summary, 300),
    body: draft.body.trim().slice(0, 20000),
    status: "DRAFT",
    category: "MATCH_REPORT",
    kind: "report",
    match_id: m.id,
    team_ids: [m.home_team_id, m.away_team_id],
    competition_id: m.competition_id,
    seo_title: draft.seoTitle.trim() ? clip(draft.seoTitle, 70) : null,
    seo_description: draft.metaDescription.trim() ? clip(draft.metaDescription, 160) : null,
    created_by: null,
  });
  if (error) throw new Error(`insert: ${error.message}`);
  tries.delete(m.id);
  console.log(`[auto-report] draft saved for match ${m.id}`);
}
