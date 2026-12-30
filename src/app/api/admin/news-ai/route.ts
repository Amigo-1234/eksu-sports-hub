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
import { aiMode, AiFailure, callGemini, checkLimits, FAILURE_STATUS, logUsage, withInFlight } from "@/lib/ai/gemini";
import { loadCandidates, loadFacts, loadPhotos } from "@/lib/news/ai/server";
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

  const db = await createSupabaseServerClient();
  const adminId = auth.identity.id;
  const limited = await checkLimits(db, adminId);
  if (limited) return fail(limited, 429, { code: "LIMIT" });

  return withInFlight(adminId, async () => {
    const imageCount = req.action === "generate" ? req.photos.length : 0;
    try {
      const facts = await loadFacts(req, db);
      if (req.action === "generate") {
        const cand = await loadCandidates(db);
        const input = { type: req.type, length: req.length, notes: req.notes, photoCount: req.photos.length };
        if (mode === "mock") {
          await logUsage(db, { action: "generate", mock: true, ok: true, image_count: imageCount });
          return NextResponse.json({ ok: true, mock: true, draft: mockDraft(input, facts) });
        }
        const storage = serviceClient();
        if (req.photos.length && !storage) return fail("Photos cannot be read right now. Remove them or try again later.", 503);
        let images;
        try {
          images = storage ? await loadPhotos(storage, req.photos) : [];
        } catch (e) {
          const msg = e instanceof Error && e.message === "PHOTOS_TOO_BIG" ? "The photos are too large together. Use fewer photos." : "A photo could not be read. Remove it and add it again.";
          return fail(msg);
        }
        const out = await callGemini({ system: SYSTEM_INSTRUCTION, prompt: generatePrompt(input, facts, cand), images, schema: DRAFT_SCHEMA, maxOutputTokens: 8192 });
        const draft = parseDraft(out.text, req.photos.length, cand);
        await logUsage(db, { action: "generate", mock: false, ok: true, image_count: imageCount, input_tokens: out.inputTokens, output_tokens: out.outputTokens, model: out.model });
        return NextResponse.json({ ok: true, mock: false, draft, model: out.model });
      }
      const tInput = { field: req.field, op: req.op, notes: req.notes, current: req.current };
      if (mode === "mock") {
        await logUsage(db, { action: "transform", mock: true, ok: true, image_count: 0 });
        return NextResponse.json({ ok: true, mock: true, text: mockTransform(tInput) });
      }
      const out = await callGemini({ system: SYSTEM_INSTRUCTION, prompt: transformPrompt(tInput, facts), images: [], schema: TRANSFORM_SCHEMA, maxOutputTokens: 6144 });
      const text = parseTransform(out.text, req.field);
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
