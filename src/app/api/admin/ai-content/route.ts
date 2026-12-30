import { NextResponse } from "next/server";
import { assertAdmin } from "@/lib/admin/permissions";
import {
  ANNOUNCE_SCHEMA, ANNOUNCE_SYSTEM, announcePrompt, CAPTION_SYSTEM, captionPrompt, captionSchema, createMask, factLines, missingFacts, parseAnnouncement, parseCaptions,
  parseContentRequest, parseSpotlight, readyMade, sensitiveTopic, SPOTLIGHT_SCHEMA, spotlightDraft, spotlightLines, spotlightMissing, spotlightPrompt, type ContentRequest,
} from "@/lib/ai/content";
import { captionFacts, ContentError, spotlightFacts } from "@/lib/ai/content-server";
import { aiMode, AiFailure, callGemini, checkLimits, FAILURE_STATUS, logUsage, personalDataAllowed, withInFlight } from "@/lib/ai/gemini";
import { registeredNames } from "@/lib/ai/names";
import type { AiAction } from "@/lib/ai/pricing";
import { isSameOrigin } from "@/lib/same-origin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * POST /api/admin/ai-content — captions, video descriptions, announcement
 * wording and player spotlights. ADMIN only, same-origin. Returns text for the
 * admin to edit; it never saves, publishes or changes a record.
 *
 * `ai: false` builds the text from the record with ordinary code (no request
 * to Google, no limit used). `ai: true` asks Gemini for another wording. Names
 * and contact details are replaced by placeholders first, unless the server is
 * marked as paid (GEMINI_PAID=1); text about one person is not sent at all.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 150;

const fail = (error: string, status = 400, code?: string) => NextResponse.json({ ok: false, error, code }, { status });
const OFF = "Gemini is not set up on this server. You can still write the text yourself.";
const PERSONAL = "This is about one person. Google's free plan does not allow personal details, so the text is built from the record instead.";
const SENSITIVE = "This mentions health, police or a bereavement. Such details are not sent to Google on the free plan, even without a name. Please write it yourself.";
const ACTION: Record<ContentRequest["task"], AiAction> = { captions: "caption", announcement: "announcement", spotlight: "spotlight" };

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail("Not allowed", 403);
  const auth = await assertAdmin();
  if (!auth.ok) return fail(auth.error, 403);
  if (Number(request.headers.get("content-length") ?? 0) > 32 * 1024) return fail("The request is too large. Shorten the notes.", 413);
  const req = parseContentRequest(await request.json().catch(() => null));
  if (typeof req === "string") return fail(req);
  const mode = aiMode();
  const paid = personalDataAllowed();

  try {
    if (req.task === "announcement") {
      if (!req.ai) return fail("Unknown request.");
      if (mode === "off") return fail(OFF, 503, "OFF");
      if (!paid && sensitiveTopic(req.notes)) return fail(SENSITIVE, 403, "PERSONAL_DATA");
      const mask = createMask([], paid ? [] : await registeredNames(await createSupabaseServerClient()), !paid);
      const prompt = mask.hide(announcePrompt(req.notes, req.tone));
      return await generate(req, auth.identity.id, { system: ANNOUNCE_SYSTEM, prompt, schema: ANNOUNCE_SCHEMA, manual: "fill in the card yourself" }, (raw) => parseAnnouncement(raw, req.notes, mask), () => ({
        draft: { title: "[MOCK] Announcement", subtitle: "", body: req.notes, bullets: "", date: "", time: "", venue: "", cta: "", issuedBy: "", issuedRole: "", contact: "" }, missing: ["This is the test stand-in, not Gemini."], check: [],
      }));
    }

    if (req.task === "spotlight") {
      const { facts, teamIds } = await spotlightFacts(req.playerId);
      const ready = { facts: spotlightLines(facts), missing: spotlightMissing(facts), teamIds };
      // A spotlight is about one named student: never sent on the free plan.
      if (!req.ai || mode === "off" || !paid) return NextResponse.json({ ok: true, ai: false, draft: spotlightDraft(facts, req.notes), check: [], note: req.ai && mode !== "off" ? PERSONAL : null, ...ready });
      const mask = createMask([], [], false);
      return await generate(req, auth.identity.id, { system: CAPTION_SYSTEM, prompt: mask.hide(spotlightPrompt(facts, req.tone, req.notes)), schema: SPOTLIGHT_SCHEMA, manual: "use the ready-made text" }, (raw) => ({ ...parseSpotlight(raw, facts, req.notes, mask), ...ready }), () => ({ draft: spotlightDraft(facts, req.notes), check: ["This is the test stand-in, not Gemini."], ...ready }));
    }

    const facts = await captionFacts(req.source);
    const captions = readyMade(facts);
    const sensitive = sensitiveTopic(`${facts.title}\n${facts.text}\n${req.notes}`);
    const canAi = mode !== "off" && (paid || (!facts.personal && !sensitive));
    const ready = { facts: factLines(facts), missing: missingFacts(facts), canAi, why: canAi ? null : mode === "off" ? OFF : sensitive ? SENSITIVE : PERSONAL };
    if (!req.ai) return NextResponse.json({ ok: true, ai: false, captions, check: [], note: null, ...ready });
    if (!canAi) return fail(ready.why!, 403, "PERSONAL_DATA");
    if (!Object.values(captions).some(Boolean) && !req.notes) return fail("Add a title, a match or a note first, so there is something to write about.");
    const known = [...new Set([...facts.players, ...(facts.match?.goals ?? []).flatMap((g) => g.player ?? [])])];
    const mask = createMask(known, paid ? [] : await registeredNames(await createSupabaseServerClient()), !paid);
    return await generate(
      req,
      auth.identity.id,
      { system: CAPTION_SYSTEM, prompt: mask.hide(captionPrompt(facts, req.tone, req.notes)), schema: captionSchema(facts.video), manual: "use the ready-made text" },
      (raw) => {
        const r = parseCaptions(raw, facts, req.notes, mask);
        // Contradicts the record: the admin never sees it.
        if (r.wrong) throw new AiFailure("BAD_OUTPUT", `The AI text was not used because ${r.wrong}. The ready-made text is still here. You can try again.`);
        return { captions: r.captions, check: r.check, ...ready };
      },
      () => ({ captions: Object.fromEntries(Object.entries(captions).map(([k, v]) => [k, `[MOCK ${req.tone}] ${v}`])), check: ["This is the test stand-in, not Gemini."], ...ready }),
    );
  } catch (e) {
    if (e instanceof ContentError) return fail(e.message, 404);
    console.error("[ai-content] unexpected:", e instanceof Error ? e.message : "unknown error");
    return fail("The records could not be read right now. Try again.", 500, "ERROR");
  }
}

/** One limited, logged Gemini request, checked before it is returned. */
async function generate(req: ContentRequest, adminId: string, call: { system: string; prompt: string; schema: object; manual: string }, parse: (raw: string) => object, mock: () => object): Promise<NextResponse> {
  const db = await createSupabaseServerClient();
  const limited = await checkLimits(db, adminId);
  if (limited) return fail(limited, 429, "LIMIT");
  const isMock = aiMode() === "mock";
  return withInFlight(adminId, async () => {
    let out: Awaited<ReturnType<typeof callGemini>> | null = null;
    const log = (ok: boolean, code?: string) =>
      logUsage(db, { action: ACTION[req.task], mock: isMock, ok, error_code: code ?? null, image_count: 0, input_tokens: out?.inputTokens, output_tokens: out?.outputTokens, model: out?.model });
    try {
      if (!isMock) out = await callGemini({ ...call, images: [], maxOutputTokens: 4096 });
      const result = out ? parse(out.text) : mock();
      await log(true);
      return NextResponse.json({ ok: true, ai: true, mock: isMock, note: null, ...result });
    } catch (e) {
      const f = e instanceof AiFailure ? e : e instanceof Error && e.message === "BAD_OUTPUT" ? new AiFailure("BAD_OUTPUT", `Gemini's answer could not be used. Try again, or ${call.manual}.`) : null;
      if (!f) console.error("[ai-content] unexpected:", e instanceof Error ? e.message : "unknown error");
      await log(false, f?.code ?? "ERROR");
      return fail(f?.message ?? `Something went wrong. Try again, or ${call.manual}.`, f ? FAILURE_STATUS[f.code] : 500, f?.code ?? "ERROR");
    }
  });
}
