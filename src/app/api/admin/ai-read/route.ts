import { NextResponse } from "next/server";
import { assertAdmin } from "@/lib/admin/permissions";
import {
  FIXTURES_PROMPT, FIXTURES_SCHEMA, FIXTURES_SYSTEM, MOCK_ANSWER, parseFixturesAnswer, parseSquadAnswer, PDF_MAX_PAGES, READ_MAX_BYTES, SQUAD_PROMPT, SQUAD_SCHEMA, SQUAD_SYSTEM, type ReadKind,
} from "@/lib/ai/extract";
import { aiMode, AiFailure, callGemini, checkLimits, FAILURE_STATUS, logUsage, personalDataAllowed, withInFlight } from "@/lib/ai/gemini";
import { sniffType } from "@/lib/registration/rules";
import { isSameOrigin } from "@/lib/same-origin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * POST /api/admin/ai-read (multipart: kind, file) — copies fixtures or a team
 * list out of a picture. ADMIN only, same-origin, limited and logged like every
 * AI request. The file is held in memory for this request only: it is never
 * stored, and nothing is saved until the admin confirms the rows on screen.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 150;

const fail = (error: string, status = 400, code?: string) => NextResponse.json({ ok: false, error, code }, { status });
const MANUAL: Record<ReadKind, string> = { fixtures: "paste the fixtures as text or add them by hand", squad: "type or paste the team list" };

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail("Not allowed", 403);
  const auth = await assertAdmin();
  if (!auth.ok) return fail(auth.error, 403);
  const mode = aiMode();
  if (mode === "off") return fail("Reading pictures is not set up (GEMINI_API_KEY is missing). You can still paste text.", 503, "OFF");
  if (Number(request.headers.get("content-length") ?? 0) > READ_MAX_BYTES + 64 * 1024) return fail("That file is too large. Use one under 3 MB.", 413);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("The file could not be read. Try again.");
  }
  const kind = form.get("kind");
  if (kind !== "fixtures" && kind !== "squad") return fail("Choose what to read.");
  if (kind === "squad" && !personalDataAllowed()) return fail("Reading team lists from photos is switched off: they hold students' personal details, which Google's free plan does not allow.", 403, "PERSONAL_DATA");
  if (!personalDataAllowed() && form.get("clear") !== "1") return fail("Confirm that no faces, phone numbers or private details can be seen. Cover them first, or paste the fixtures as text.", 403, "PERSONAL_DATA");
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return fail("Choose a picture to read.");
  if (file.size > READ_MAX_BYTES) return fail("That file is too large. Use one under 3 MB.", 413);
  const bytes = Buffer.from(await file.arrayBuffer());
  const mimeType = sniffType(bytes.subarray(0, 16));
  if (!mimeType || (mimeType === "application/pdf" && kind !== "fixtures")) return fail(kind === "squad" ? "Use a photo or screenshot (JPG, PNG or WebP)." : "Use a photo, screenshot or PDF.");
  if (mimeType === "application/pdf" && (bytes.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 0) > PDF_MAX_PAGES) return fail(`Use a PDF of at most ${PDF_MAX_PAGES} pages, or a screenshot of the page you need.`);

  const db = await createSupabaseServerClient();
  const limited = await checkLimits(db, auth.identity.id);
  if (limited) return fail(limited, 429, "LIMIT");

  return withInFlight(auth.identity.id, async () => {
    let out: Awaited<ReturnType<typeof callGemini>> | null = null;
    const log = (ok: boolean, code?: string) =>
      logUsage(db, { action: kind, mock: mode === "mock", ok, error_code: code ?? null, image_count: 1, input_tokens: out?.inputTokens, output_tokens: out?.outputTokens, model: out?.model });
    try {
      if (mode === "live") {
        out = await callGemini({
          system: kind === "fixtures" ? FIXTURES_SYSTEM : SQUAD_SYSTEM,
          prompt: kind === "fixtures" ? FIXTURES_PROMPT : SQUAD_PROMPT,
          schema: kind === "fixtures" ? FIXTURES_SCHEMA : SQUAD_SCHEMA,
          images: [{ inlineData: { mimeType, data: bytes.toString("base64") } }],
          maxOutputTokens: 6144,
          temperature: 0,
          manual: MANUAL[kind],
        });
      }
      const answer = out?.text ?? MOCK_ANSWER[kind];
      const result = kind === "fixtures" ? parseFixturesAnswer(answer) : { players: parseSquadAnswer(answer) };
      await log(true);
      return NextResponse.json({ ok: true, mock: mode === "mock", ...result });
    } catch (e) {
      const f = e instanceof AiFailure ? e : e instanceof Error && e.message === "BAD_OUTPUT" ? new AiFailure("BAD_OUTPUT", `The picture could not be read properly. Try a clearer or closer one, or ${MANUAL[kind]}.`) : null;
      if (!f) console.error("[ai-read] unexpected:", e instanceof Error ? e.message : "unknown error");
      await log(false, f?.code ?? "ERROR");
      return fail(f?.message ?? `Something went wrong. Try again, or ${MANUAL[kind]}.`, f ? FAILURE_STATUS[f.code] : 500, f?.code ?? "ERROR");
    }
  });
}
