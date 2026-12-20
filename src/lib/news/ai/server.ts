import "server-only";
import { ApiError, GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getMatch } from "@/lib/data";
import { halfTimeScore } from "@/lib/events";
import { statusLongLabel } from "@/lib/status";
import { NEWS_MEDIA_BUCKET } from "../media";
import type { AiCandidates, AiFacts, AiRequest } from "./core";

/*
 * Server side of the AI Newsroom: verified facts from official records,
 * photos from the news-media bucket, the Gemini call, rate limits and the
 * usage log. The API key is read here only (never sent to the browser).
 *
 * What is sent to Gemini: the chosen story photos (max 4), the editor's notes,
 * and public match facts (teams, competition, date, venue, score, recorded
 * events with player names) plus the names of linked teams/players and the
 * public list of team/competition/fixture names for link suggestions.
 * Never sent: matriculation numbers, registration records, contact details.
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

/* ---------------------------- facts ------------------------------ */

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Lagos" });
const EVENT: Partial<Record<string, string>> = {
  GOAL: "goal", PENALTY_GOAL: "penalty goal", OWN_GOAL: "own goal", PENALTY_MISS: "missed penalty", PENALTY_SAVED: "penalty saved",
  YELLOW_CARD: "yellow card", SECOND_YELLOW: "second yellow card (sent off)", RED_CARD: "red card",
};

/** Verified facts for the prompt: public match record + names the admin linked. */
export async function loadFacts(req: AiRequest, db: SupabaseClient): Promise<AiFacts> {
  const facts: AiFacts = { today: DAY.format(new Date()), teams: [], players: [] };
  const [m, teams, comp, players] = await Promise.all([
    req.matchId ? getMatch(req.matchId).catch(() => null) : null,
    req.teamIds.length ? db.from("teams").select("name").in("id", req.teamIds) : null,
    req.competitionId ? db.from("competitions").select("name").eq("id", req.competitionId).maybeSingle() : null,
    req.playerIds.length ? db.from("players").select("display_name").in("id", req.playerIds) : null,
  ]);
  if (m) {
    const teamName = (id: string) => (id === m.homeTeamId ? m.homeTeam.name : m.awayTeam.name);
    const events = m.events
      .filter((e) => EVENT[e.type])
      .sort((a, b) => a.minute - b.minute || (a.addedTime ?? 0) - (b.addedTime ?? 0))
      .map((e) => {
        const min = e.addedTime ? `${e.minute}+${e.addedTime}'` : `${e.minute}'`;
        // Own goals count for the other side; the record keeps the player's own team.
        const forTeam = e.type === "OWN_GOAL" ? teamName(e.teamId === m.homeTeamId ? m.awayTeamId : m.homeTeamId) : teamName(e.teamId);
        const who = e.player.name ? e.player.name : "player not named in the record";
        const assist = e.assist?.name ? `, assisted by ${e.assist.name}` : "";
        return `${min} ${EVENT[e.type]} — ${who} (${e.type === "OWN_GOAL" ? `credited to ${forTeam}` : forTeam})${assist}`;
      });
    const venue = m.venue?.name && !/to be confirmed/i.test(m.venue.name) ? m.venue.name : null;
    // A half-time score can only be worked out when every goal is in the record.
    const loggedGoals = m.events.filter((e) => e.type === "GOAL" || e.type === "PENALTY_GOAL" || e.type === "OWN_GOAL").length;
    const goalsIncomplete = m.score ? loggedGoals < m.score.home + m.score.away : false;
    // Several goals all stamped 90' (or later) almost always means they were entered after the final whistle.
    const goalMinutes = m.events.filter((e) => e.type === "GOAL" || e.type === "PENALTY_GOAL" || e.type === "OWN_GOAL").map((e) => e.minute);
    const timingUnreliable = goalMinutes.length >= 2 && goalMinutes.every((min) => min >= 90);
    const started = m.status !== "SCHEDULED" && m.status !== "POSTPONED" && m.status !== "CANCELLED";
    facts.match = {
      home: m.homeTeam.name,
      away: m.awayTeam.name,
      competition: m.competition.name,
      round: m.round,
      date: DAY.format(new Date(m.kickoffAt)),
      kickoff: TIME.format(new Date(m.kickoffAt)),
      venue,
      status: m.status === "FULL_TIME" ? "Full time" : statusLongLabel(m.status),
      score: started ? m.score : null,
      halfTime: m.status === "FULL_TIME" && !goalsIncomplete && !timingUnreliable ? halfTimeScore(m) : null,
      goalsIncomplete,
      timingUnreliable,
      events,
    };
  }
  facts.teams = ((teams?.data ?? []) as { name: string }[]).map((t) => t.name);
  if (comp?.data && !m) facts.competition = (comp.data as { name: string }).name;
  facts.players = ((players?.data ?? []) as { display_name: string | null }[]).map((p) => p.display_name ?? "").filter(Boolean);
  return facts;
}

/** Public names the model may suggest linking (keys only; ids stay on the server). */
export async function loadCandidates(db: SupabaseClient): Promise<AiCandidates> {
  const from = new Date(Date.now() - 21 * 864e5).toISOString();
  const to = new Date(Date.now() + 60 * 864e5).toISOString();
  const [teams, comps, matches] = await Promise.all([
    db.from("teams").select("id, name").eq("active", true).order("name").limit(150),
    db.from("competitions").select("id, name").neq("status", "DRAFT").order("created_at", { ascending: false }).limit(20),
    db
      .from("matches")
      .select("id, scheduled_at, home:home_team_id(name), away:away_team_id(name), competition:competition_id(status)")
      .gte("scheduled_at", from)
      .lte("scheduled_at", to)
      .order("scheduled_at")
      .limit(80),
  ]);
  /* eslint-disable @typescript-eslint/no-explicit-any -- PostgREST rows mapped explicitly. */
  return {
    teams: ((teams.data ?? []) as any[]).map((t, i) => ({ key: `T${i + 1}`, id: t.id, name: t.name })),
    competitions: ((comps.data ?? []) as any[]).map((c, i) => ({ key: `C${i + 1}`, id: c.id, name: c.name })),
    matches: ((matches.data ?? []) as any[])
      .filter((r) => r.competition?.status !== "DRAFT")
      .map((r, i) => ({ key: `M${i + 1}`, id: r.id, name: `${r.home?.name} v ${r.away?.name}, ${DAY.format(new Date(r.scheduled_at))}` })),
  };
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

/** Story photos from permanent storage, as Gemini inline image parts. */
export async function loadPhotos(storage: SupabaseClient, paths: string[]) {
  const parts: { inlineData: { mimeType: string; data: string } }[] = [];
  let total = 0;
  for (const path of paths) {
    const { data, error } = await storage.storage.from(NEWS_MEDIA_BUCKET).download(path);
    if (error || !data) throw new Error("PHOTO_MISSING");
    const buf = Buffer.from(await data.arrayBuffer());
    total += buf.length;
    if (total > 14 * 1024 * 1024) throw new Error("PHOTOS_TOO_BIG");
    const mimeType = path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : "image/jpeg";
    parts.push({ inlineData: { mimeType, data: buf.toString("base64") } });
  }
  return parts;
}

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
  if ((mineToday.count ?? 0) >= PER_DAY_ADMIN) return `You have used today's ${PER_DAY_ADMIN} AI requests. The counter resets at midnight (WAT). You can still write and publish manually.`;
  if ((siteToday.count ?? 0) >= PER_DAY_SITE) return `The site has used today's ${PER_DAY_SITE} AI requests. The counter resets at midnight (WAT). You can still write and publish manually.`;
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
  row: { action: "generate" | "transform"; mock: boolean; ok: boolean; error_code?: string | null; image_count: number; input_tokens?: number | null; output_tokens?: number | null; model?: string },
) {
  const { error } = await db.from("news_ai_usage").insert({ ...row, model: row.mock ? "mock" : (row.model ?? GEMINI_MODEL) });
  if (error) console.error("[news-ai] usage log failed:", error.message);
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
      console.error(`[news-ai] ${model} unavailable (${e instanceof ApiError ? e.status : "timeout"}); ${model === MODELS[MODELS.length - 1] ? "no more models" : "trying fallback"}`);
    }
  }
  throw toFailure(last);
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
        temperature: 0.4,
        maxOutputTokens: opts.maxOutputTokens,
        // A news draft needs little reasoning; deep thinking made Google hit its deadline (504).
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        abortSignal: ctrl.signal,
      },
    });
    if (res.promptFeedback?.blockReason) throw new AiFailure("BLOCKED", "Gemini declined to work with these photos or notes. Try different photos or write the story manually.");
    const cand = res.candidates?.[0];
    if (cand?.finishReason === "SAFETY" || cand?.finishReason === "PROHIBITED_CONTENT") {
      throw new AiFailure("BLOCKED", "Gemini declined to write this story. Try different photos or write it manually.");
    }
    const text = res.text;
    if (!text) throw new AiFailure("BAD_OUTPUT", "Gemini returned an empty draft. Try again.");
    return { text, model, inputTokens: res.usageMetadata?.promptTokenCount ?? null, outputTokens: res.usageMetadata?.candidatesTokenCount ?? null };
  } finally {
    clearTimeout(timer);
  }
}

function toFailure(e: unknown): AiFailure {
  if (e instanceof AiFailure) return e;
  const msg = e instanceof Error ? e.message : String(e);
  if (e instanceof ApiError) {
    console.error(`[news-ai] Gemini ${e.status}: ${msg.slice(0, 300)}`);
    if (e.status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg)) {
      return new AiFailure("QUOTA", "Gemini's free quota for this project is used up for now. Try again later (daily quotas reset at midnight US Pacific time, 8–9 am WAT), or write the story manually. Nothing is charged.");
    }
    if (e.status === 401 || e.status === 403) return new AiFailure("AUTH", "The Gemini API key was rejected. Check GEMINI_API_KEY on Render.");
    if (e.status === 404) return new AiFailure("MODEL", `The Gemini model "${GEMINI_MODEL}" is not available to this key. Check GEMINI_MODEL on Render.`);
    if (e.status === 400 && /safety|blocked/i.test(msg)) return new AiFailure("BLOCKED", "Gemini declined to work with these photos or notes.");
    if (e.status === 504) return new AiFailure("TIMEOUT", "Gemini took too long to answer. Try again, perhaps with fewer photos or shorter notes.");
    if (e.status === 503 || e.status === 500) return new AiFailure("UNAVAILABLE", "Google's Gemini models are overloaded right now (high demand on Google's side). Try again in a few minutes, or write the story manually.");
    return new AiFailure("UNAVAILABLE", "Gemini is not responding properly right now. Try again in a minute, or write the story manually.");
  }
  if (/abort|timed? ?out|timeout/i.test(msg) || (e instanceof Error && e.name === "AbortError")) {
    return new AiFailure("TIMEOUT", "Gemini took too long to answer. Try again, perhaps with fewer photos.");
  }
  console.error("[news-ai] Gemini call failed:", msg.slice(0, 300));
  return new AiFailure("UNAVAILABLE", "Gemini could not be reached. Try again in a minute, or write the story manually.");
}
