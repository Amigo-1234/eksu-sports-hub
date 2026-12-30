import "server-only";
import { ApiError, GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AiAction } from "./pricing";

/*
 * The one place EKSU Sports Hub talks to Gemini. Every AI feature (newsroom,
 * fixture reader, squad reader) uses callGemini(), checkLimits() and logUsage()
 * from here, so they share the key, model, timeouts, daily limits and usage log.
 * The API key is read here only. Nothing here saves or publishes anything.
 * See docs/AI.md.
 */

export const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
/**
 * Second free-tier model, tried once when the main one is overloaded (503/500)
 * or its own free-tier limit is reached (429). Never a paid switch: without
 * billing on the Google project nothing can be charged. "none" disables it.
 */
const FALLBACK = process.env.GEMINI_FALLBACK_MODEL?.trim() || "gemini-3.5-flash-lite";
const MODELS = [...new Set([GEMINI_MODEL, ...(FALLBACK === "none" ? [] : [FALLBACK])])];
/** Main model gets 75 s; the lighter fallback 45 s, so a full try stays near two minutes. */
const TIMEOUT_MS = 75_000;
const FALLBACK_TIMEOUT_MS = 45_000;
const PER_MINUTE = 6;
export const PER_DAY_ADMIN = Number(process.env.NEWS_AI_ADMIN_DAILY_LIMIT) || 60;
export const PER_DAY_SITE = Number(process.env.NEWS_AI_DAILY_LIMIT) || 150;

export type AiMode = "live" | "mock" | "off";

/** live: real key; mock: development stand-in (GEMINI_MOCK=1, never in production); off: not set up. */
export function aiMode(): AiMode {
  if (process.env.GEMINI_API_KEY?.trim()) return "live";
  if (process.env.GEMINI_MOCK === "1" && process.env.NODE_ENV !== "production") return "mock";
  return "off";
}

/**
 * Google's terms for unpaid Gemini use: submitted content may be read by people
 * and used to improve Google products, and personal information must not be sent.
 * Features that would send unpublished personal details (squad lists) stay off
 * until the Google project has billing and GEMINI_PAID=1 is set on the server.
 */
export const personalDataAllowed = (): boolean => aiMode() === "mock" || (aiMode() === "live" && process.env.GEMINI_PAID === "1");

/* -------------------------- rate limits -------------------------- */

const inFlight = new Set<string>();

/** Returns a message when the admin (or the whole site) has hit a limit. */
export async function checkLimits(db: SupabaseClient, adminId: string): Promise<string | null> {
  if (inFlight.has(adminId)) return "Your previous AI request is still running. Wait for it to finish.";
  const minute = new Date(Date.now() - 60_000).toISOString();
  const day = startOfWatDay();
  const [mine, mineToday, siteToday] = await Promise.all([
    db.from("news_ai_usage").select("id", { count: "exact", head: true }).eq("admin_id", adminId).gte("created_at", minute),
    db.from("news_ai_usage").select("id", { count: "exact", head: true }).eq("admin_id", adminId).gte("created_at", day),
    db.from("news_ai_usage").select("id", { count: "exact", head: true }).gte("created_at", day),
  ]);
  if (mine.error || mineToday.error || siteToday.error) return "AI usage could not be checked right now. Try again shortly.";
  if ((mine.count ?? 0) >= PER_MINUTE) return "That is a lot of AI requests in one minute. Wait a minute and try again.";
  if ((mineToday.count ?? 0) >= PER_DAY_ADMIN) return `You have used today's ${PER_DAY_ADMIN} AI requests. The counter resets at midnight (WAT). You can still do everything by hand.`;
  if ((siteToday.count ?? 0) >= PER_DAY_SITE) return `The site has used today's ${PER_DAY_SITE} AI requests. The counter resets at midnight (WAT). You can still do everything by hand.`;
  return null;
}

export function startOfWatDay(now = Date.now()): string {
  const wat = new Date(now + 3600_000); // WAT = UTC+1, no daylight saving
  return new Date(Date.UTC(wat.getUTCFullYear(), wat.getUTCMonth(), wat.getUTCDate()) - 3600_000).toISOString();
}

export async function withInFlight<T>(adminId: string, fn: () => Promise<T>): Promise<T> {
  inFlight.add(adminId);
  try {
    return await fn();
  } finally {
    inFlight.delete(adminId);
  }
}

export async function logUsage(
  db: SupabaseClient,
  row: { action: AiAction; mock: boolean; ok: boolean; error_code?: string | null; image_count: number; input_tokens?: number | null; output_tokens?: number | null; model?: string },
) {
  const full = { ...row, model: row.mock ? "mock" : (row.model ?? GEMINI_MODEL) };
  let { error } = await db.from("news_ai_usage").insert(full);
  // Before migration 20261230100000 the table only knows the newsroom's actions. Every
  // request must still count towards the daily limits, so it is logged as "generate".
  if (error?.code === "23514") ({ error } = await db.from("news_ai_usage").insert({ ...full, action: "generate" }));
  if (error) console.error("[ai] usage log failed:", error.message);
}

/* ---------------------------- Gemini ----------------------------- */

export class AiFailure extends Error {
  constructor(
    public code: "QUOTA" | "TIMEOUT" | "BLOCKED" | "BAD_OUTPUT" | "AUTH" | "UNAVAILABLE" | "MODEL",
    message: string,
  ) {
    super(message);
  }
}

export const FAILURE_STATUS: Record<AiFailure["code"], number> = { QUOTA: 429, TIMEOUT: 504, BLOCKED: 422, BAD_OUTPUT: 502, AUTH: 503, UNAVAILABLE: 503, MODEL: 503 };

type CallOpts = {
  system: string;
  prompt: string;
  images: { inlineData: { mimeType: string; data: string } }[];
  schema: object;
  maxOutputTokens: number;
  /** 0 for copying what is on a page; the default suits writing. */
  temperature?: number;
  /** What to do instead, ending the error messages: "write the story manually". */
  manual?: string;
};
type CallResult = { text: string; inputTokens: number | null; outputTokens: number | null; model: string };

/** Overloaded or out of this model's free requests: worth one try on the fallback model. */
const retryable = (e: unknown) =>
  (e instanceof ApiError && [429, 500, 503, 504].includes(e.status)) ||
  (e instanceof Error && !(e instanceof AiFailure) && (e.name === "AbortError" || /abort|timed? ?out|timeout/i.test(e.message)));

/**
 * Structured-output request on the main model; if Google reports it overloaded
 * (or its free limit reached), one attempt on the fallback model. No other retries.
 */
export async function callGemini(opts: CallOpts): Promise<CallResult> {
  let last: unknown;
  for (const model of MODELS) {
    try {
      return await callModel(model, opts, model === MODELS[0] ? TIMEOUT_MS : FALLBACK_TIMEOUT_MS);
    } catch (e) {
      last = e;
      if (!retryable(e)) break;
      console.error(`[ai] ${model} unavailable (${e instanceof ApiError ? e.status : "timeout"}); ${model === MODELS[MODELS.length - 1] ? "no more models" : "trying fallback"}`);
    }
  }
  throw toFailure(last, opts.manual ?? "write the story manually");
}

async function callModel(model: string, opts: CallOpts, timeoutMs: number): Promise<CallResult> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!.trim(), httpOptions: { timeout: timeoutMs, retryOptions: { attempts: 1 } } });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs + 2_000);
  try {
    const res = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts: [...opts.images, { text: opts.prompt }] }],
      config: {
        systemInstruction: opts.system,
        responseMimeType: "application/json",
        responseJsonSchema: opts.schema,
        temperature: opts.temperature ?? 0.4,
        maxOutputTokens: opts.maxOutputTokens,
        // These tasks need little reasoning; deep thinking made Google hit its deadline (504).
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        abortSignal: ctrl.signal,
      },
    });
    if (res.promptFeedback?.blockReason) throw new AiFailure("BLOCKED", `Gemini declined to work with this. Try something different or do it by hand.`);
    const cand = res.candidates?.[0];
    if (cand?.finishReason === "SAFETY" || cand?.finishReason === "PROHIBITED_CONTENT") {
      throw new AiFailure("BLOCKED", "Gemini declined this request. Try something different or do it by hand.");
    }
    const text = res.text;
    if (!text) throw new AiFailure("BAD_OUTPUT", "Gemini returned an empty answer. Try again.");
    return { text, model, inputTokens: res.usageMetadata?.promptTokenCount ?? null, outputTokens: outputTokens(res.usageMetadata) };
  } finally {
    clearTimeout(timer);
  }
}

/** Google bills thinking as output, so it is counted with the answer. */
const outputTokens = (u?: { candidatesTokenCount?: number; thoughtsTokenCount?: number }): number | null =>
  u?.candidatesTokenCount == null && u?.thoughtsTokenCount == null ? null : (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0);

function toFailure(e: unknown, manual: string): AiFailure {
  if (e instanceof AiFailure) return e;
  const msg = e instanceof Error ? e.message : String(e);
  if (e instanceof ApiError) {
    console.error(`[ai] Gemini ${e.status}: ${msg.slice(0, 300)}`);
    if (e.status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg)) {
      return new AiFailure("QUOTA", `Gemini's free quota for this project is used up for now. Try again later (daily quotas reset at midnight US Pacific time, 8–9 am WAT), or ${manual}. Nothing is charged.`);
    }
    if (e.status === 401 || e.status === 403) return new AiFailure("AUTH", "The Gemini API key was rejected. Check GEMINI_API_KEY on Render.");
    if (e.status === 404) return new AiFailure("MODEL", `The Gemini model "${GEMINI_MODEL}" is not available to this key. Check GEMINI_MODEL on Render.`);
    if (e.status === 400 && /safety|blocked/i.test(msg)) return new AiFailure("BLOCKED", "Gemini declined to work with these photos or notes.");
    if (e.status === 504) return new AiFailure("TIMEOUT", "Gemini took too long to answer. Try again, perhaps with a smaller photo or shorter notes.");
    if (e.status === 503 || e.status === 500) return new AiFailure("UNAVAILABLE", `Google's Gemini models are overloaded right now (high demand on Google's side). Try again in a few minutes, or ${manual}.`);
    return new AiFailure("UNAVAILABLE", `Gemini is not responding properly right now. Try again in a minute, or ${manual}.`);
  }
  if (/abort|timed? ?out|timeout/i.test(msg) || (e instanceof Error && e.name === "AbortError")) {
    return new AiFailure("TIMEOUT", "Gemini took too long to answer. Try again, perhaps with fewer photos.");
  }
  console.error("[ai] Gemini call failed:", msg.slice(0, 300));
  return new AiFailure("UNAVAILABLE", `Gemini could not be reached. Try again in a minute, or ${manual}.`);
}
