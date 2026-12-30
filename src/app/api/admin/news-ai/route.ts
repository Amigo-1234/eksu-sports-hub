import { NextResponse } from "next/server";
import { assertAdmin } from "@/lib/admin/permissions";
import {
  DRAFT_SCHEMA,
  generatePrompt,
  mockDraft,
  mockTransform,
  parseAiRequest,
  parseDraft,
  parseTransform,
  SYSTEM_INSTRUCTION,
  TRANSFORM_SCHEMA,
  transformPrompt,
} from "@/lib/news/ai/core";
import { createMask, PLACEHOLDER_RULE, showJson } from "@/lib/ai/content";
import { registeredNames } from "@/lib/ai/names";
import { blockedReason, draftWarnings, hideRequest } from "@/lib/news/ai/privacy";
import { aiMode, AiFailure, callGemini, checkLimits, FAILURE_STATUS, logUsage, personalDataAllowed, withInFlight } from "@/lib/ai/gemini";
import { loadCandidates, loadFacts, loadPhotos, storyMatch } from "@/lib/news/ai/server";
import { serviceClient } from "@/lib/registration/server";
import { isSameOrigin } from "@/lib/same-origin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * POST /api/admin/news-ai — AI Newsroom (Gemini). ADMIN only, same-origin.
 * Returns a draft or one rewritten section for the editor to review; it never
 * saves or publishes anything. Rate-limited per admin and per day; every
 * request is logged in news_ai_usage (the usage counter on Admin → News).
 */
export const dynamic = "force-dynamic";
export const maxDuration = 150;

const fail = (error: string, status = 400, extra: Record<string, unknown> = {}) => NextResponse.json({ ok: false, error, ...extra }, { status });

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail("Not allowed", 403);
  const auth = await assertAdmin();
  if (!auth.ok) return fail(auth.error, 403);
  const mode = aiMode();
  if (mode === "off") return fail("The AI assistant is not set up yet (GEMINI_API_KEY is missing). You can still write and publish stories manually.", 503, { code: "OFF" });
  if (Number(request.headers.get("content-length") ?? 0) > 64 * 1024) return fail("The request is too large. Shorten the notes or the story.", 413);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("The request could not be read.");
  }
  const req = parseAiRequest(body);
  if (typeof req === "string") return fail(req);

  // Google's free plan: people read what is sent, so names are hidden, photos stay here, and stories about one person are not sent.
  const paid = personalDataAllowed();
  const blocked = paid ? null : blockedReason(req);
  if (blocked) return fail(blocked, 403, { code: "PERSONAL_DATA" });

  const db = await createSupabaseServerClient();
  const adminId = auth.identity.id;
  const limited = await checkLimits(db, adminId);
  if (limited) return fail(limited, 429, { code: "LIMIT" });

  return withInFlight(adminId, async () => {
    const photos = req.action === "generate" && paid ? req.photos : [];
    const imageCount = photos.length;
    try {
      const facts = await loadFacts(req, db);
      const scorers = (facts.match?.events ?? []).flatMap((e) => e.match(/ — (.+?) \(/)?.[1] ?? []).filter((n) => !/not named/.test(n));
      const mask = createMask([...facts.players, ...scorers], paid ? [] : await registeredNames(db), !paid);
      const hidden = hideRequest(req, facts, mask);
      const system = SYSTEM_INSTRUCTION + (mask.hidden() ? PLACEHOLDER_RULE : "");
      if (req.action === "generate") {
        const cand = await loadCandidates(db);
        const input = { type: req.type, length: req.length, notes: req.notes, photoCount: photos.length };
        if (mode === "mock") {
          await logUsage(db, { action: "generate", mock: true, ok: true, image_count: imageCount });
          return NextResponse.json({ ok: true, mock: true, draft: mockDraft(input, facts) });
        }
        const storage = serviceClient();
        if (photos.length && !storage) return fail("Photos cannot be read right now. Remove them or try again later.", 503);
        let images;
        try {
          images = storage && photos.length ? await loadPhotos(storage, photos) : [];
        } catch (e) {
          const msg = e instanceof Error && e.message === "PHOTOS_TOO_BIG" ? "The photos are too large together. Use fewer photos." : "A photo could not be read. Remove it and add it again.";
          return fail(msg);
        }
        const out = await callGemini({ system, prompt: generatePrompt({ ...input, notes: hidden.req.notes }, hidden.facts, cand), images, schema: DRAFT_SCHEMA, maxOutputTokens: 8192 });
        const draft = parseDraft(showJson(out.text, mask), photos.length, cand);
        if (!draft.needsInfo) draft.toConfirm = [...draftWarnings([draft.headline, draft.summary, draft.body].join("\n"), facts, req.notes, await storyMatch(req.matchId)), ...draft.toConfirm].slice(0, 10);
        await logUsage(db, { action: "generate", mock: false, ok: true, image_count: imageCount, input_tokens: out.inputTokens, output_tokens: out.outputTokens, model: out.model });
        return NextResponse.json({ ok: true, mock: false, draft, model: out.model, photosKept: req.photos.length > photos.length });
      }
      const tInput = { field: req.field, op: req.op, notes: req.notes, current: req.current };
      if (mode === "mock") {
        await logUsage(db, { action: "transform", mock: true, ok: true, image_count: 0 });
        return NextResponse.json({ ok: true, mock: true, text: mockTransform(tInput) });
      }
      const out = await callGemini({ system, prompt: transformPrompt({ ...tInput, notes: hidden.req.notes, ...(hidden.req.action === "transform" ? { current: hidden.req.current } : {}) }, hidden.facts), images: [], schema: TRANSFORM_SCHEMA, maxOutputTokens: 6144 });
      const text = parseTransform(showJson(out.text, mask), req.field);
      await logUsage(db, { action: "transform", mock: false, ok: true, image_count: 0, input_tokens: out.inputTokens, output_tokens: out.outputTokens, model: out.model });
      return NextResponse.json({ ok: true, mock: false, text, model: out.model });
    } catch (e) {
      const f =
        e instanceof AiFailure
          ? e
          : e instanceof Error && e.message === "BAD_OUTPUT"
            ? new AiFailure("BAD_OUTPUT", "Gemini returned a draft that could not be used. Try again.")
            : null;
      if (!f) console.error("[news-ai] unexpected:", e instanceof Error ? e.message : e);
      await logUsage(db, { action: req.action, mock: mode === "mock", ok: false, error_code: f?.code ?? "ERROR", image_count: imageCount });
      return fail(f?.message ?? "Something went wrong. Try again, or write the story manually.", f ? FAILURE_STATUS[f.code] : 500, { code: f?.code ?? "ERROR" });
    }
  });
}
