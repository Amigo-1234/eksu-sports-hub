/**
 * AI Newsroom: article types, prompts, the structured-output schema and the
 * checks applied to whatever the model returns. Pure (no I/O), shared by the
 * editor and the server route, and unit-tested (tests/news-ai.test.ts).
 *
 * Ground rules, enforced in the prompt and re-checked here:
 *  - facts come only from the official match record, the editor's own notes
 *    and what is plainly visible in the photos;
 *  - nobody is named from their appearance; names come from records or notes;
 *  - no invented scores, scorers, injuries, quotes or achievements;
 *  - the AI only fills the editor — a person always reviews and publishes.
 */

export const NEWS_AI_MAX_PHOTOS = 4;
export const NEWS_AI_NOTES_MAX = 2000;

export const ARTICLE_TYPES = {
  AUTO: { label: "Let the AI decide", category: "UPDATE", guide: "Choose the most suitable news format for the photos, notes and facts (for example a match preview, full-time report, training update or general news), then write it in that format. If it is a full-time report, the final score must be in the facts or notes." },
  BREAKING: { label: "Breaking news", category: "UPDATE", guide: "Lead with the single new development in the first sentence. Short paragraphs. No background padding." },
  PREVIEW: { label: "Match preview", category: "COMPETITION", guide: "Who plays whom, when and where, what is at stake and recent form only if it appears in the facts. Future tense." },
  REPORT: { label: "Full-time match report", category: "MATCH_REPORT", guide: "Lead with the result and the decisive moment. Goals in order with minutes from the record. Past tense. Needs the final score." },
  TRAINING: { label: "Team training update", category: "TEAM_UPDATE", guide: "Describe the session (warm-ups, drills, preparation) as seen in the photos and notes, and what the team is preparing for if known." },
  INTERVIEW: { label: "Player interview", category: "INTERVIEW", guide: "Built around quotes. Use ONLY quotes written word for word in the editor's notes, inside quotation marks, attributed exactly as given. If no quotes are supplied, ask for them." },
  INJURY: { label: "Injury update", category: "TEAM_UPDATE", guide: "State only the injury details the editor supplied (who, what, expected return). Never guess a diagnosis or a return date. Ask if they are missing." },
  TOURNAMENT: { label: "Tournament announcement", category: "COMPETITION", guide: "What is announced, who can take part, key dates and where to register or follow, only as supplied." },
  TEAM: { label: "Transfer / team update", category: "TEAM_UPDATE", guide: "The change at the team (signing, appointment, kit, squad news) as supplied, and what it means for the next fixture if known." },
  GENERAL: { label: "General sports news", category: "UPDATE", guide: "A clear, factual news story with the most important point first." },
} as const;
export type ArticleType = keyof typeof ARTICLE_TYPES;

export const LENGTHS = {
  short: { label: "Short", words: "120–220 words in 2–4 paragraphs" },
  standard: { label: "Standard", words: "250–450 words in 4–6 paragraphs" },
  detailed: { label: "Detailed", words: "500–800 words in 6–9 paragraphs" },
} as const;
export type ArticleLength = keyof typeof LENGTHS;

export const TRANSFORM_FIELDS = { title: 140, summary: 300, body: 20000 } as const;
export type TransformField = keyof typeof TRANSFORM_FIELDS;
export const TRANSFORM_OPS = {
  regenerate: "Write a fresh version of this section that fits the current story.",
  rewrite: "Rewrite it in a cleaner, more professional news style. Keep every fact and do not add new ones.",
  improve: "Make it sharper, clearer and more specific, still strictly factual. No clickbait, no exclamation marks.",
  shorten: "Make it noticeably shorter (about half the length) while keeping the most important facts.",
  expand: "Make it fuller (about 1.5× longer) using ONLY facts already in the story, the verified facts and the notes. Never pad with invented detail; if there is nothing more to say, return it nearly unchanged.",
} as const;
export type TransformOp = keyof typeof TRANSFORM_OPS;

/** Categories the news table accepts (mirrors NEWS_CATEGORIES in ../feed). */
export const AI_CATEGORIES = ["MATCH_REPORT", "PLAYER_SPOTLIGHT", "TEAM_UPDATE", "COMPETITION", "INTERVIEW", "UPDATE"] as const;
export type AiCategory = (typeof AI_CATEGORIES)[number];

/** Verified facts the server pulls from official records (never from the browser). */
export interface AiFacts {
  today: string;
  match?: {
    home: string;
    away: string;
    competition: string;
    round: string;
    date: string;
    kickoff: string;
    venue: string | null;
    status: string;
    score: { home: number; away: number } | null;
    halfTime?: { home: number; away: number } | null;
    /** Fewer goals were logged than the final score shows: timing and scorers are unknown. */
    goalsIncomplete?: boolean;
    /** Every goal is stamped 90'+: entered after the match, so minutes are not real. */
    timingUnreliable?: boolean;
    events: string[];
  };
  competition?: string;
  teams: string[];
  players: string[];
}

/** Things the model may suggest linking, by short key (so it cannot invent ids). */
export interface AiCandidates {
  teams: { key: string; id: string; name: string }[];
  competitions: { key: string; id: string; name: string }[];
  matches: { key: string; id: string; name: string }[];
}

export interface AiDraft {
  needsInfo: boolean;
  questions: string[];
  headline: string;
  summary: string;
  body: string;
  category: AiCategory;
  seoTitle: string;
  metaDescription: string;
  slug: string;
  photos: { alt: string; caption: string }[];
  factsUsed: string[];
  toConfirm: string[];
  suggested: { teamIds: string[]; competitionId: string | null; matchId: string | null };
}

const BANNED = [
  "thrilling", "electrifying", "showcased", "testament to", "unwavering", "in conclusion", "delve", "a night to remember",
  "edge-of-the-seat", "nail-biting", "masterclass", "game-changer", "it remains to be seen", "all eyes", "rollercoaster",
];

export const SYSTEM_INSTRUCTION = `You are the news desk writer for EKSU Sports Hub, the official sports platform of Ekiti State University (EKSU), Nigeria.
You write clear, professional football journalism for students and staff, in British English.

STRICT RULES — breaking any of them makes the draft unusable:
1. Use ONLY: (a) the VERIFIED FACTS block, (b) the EDITOR NOTES, (c) what is plainly visible in the photos.
2. Never invent or guess scores, scorers, minutes, line-ups, injuries, transfers, quotes, statistics, records, attendance, trophies, dates, times or venues.
3. Never identify a person from how they look. Only name people who are named in the facts or notes, and never link a name to a specific person in a photo unless the notes say who it is. Otherwise say "players", "the squad", "a player in the white kit".
4. Quotes: only words given word for word in the notes, in quotation marks, attributed exactly as the notes say. Never write a quote yourself.
5. Do not describe the weather, the crowd or emotions unless they are visible in the photos or stated in the notes.
6. If the facts needed for the chosen article type are missing (for example a match report without a final score, an interview without quotes, an injury update without who is injured), set needs_info to true, ask up to 4 short, specific questions, and leave headline, summary and body empty.
7. Style: plain, confident, specific. No hype, no clichés, no emojis, no hashtags, no exclamation marks, no rhetorical questions, no closing moral. Avoid these words and phrases: ${BANNED.join(", ")}. Vary sentence openings; do not repeat the headline in the first sentence word for word.
8. Body: plain text paragraphs separated by one blank line. No markdown, no headings, no bullet points, no byline, no date line.
9. Write for the EKSU community: use the team and competition names exactly as given.`;

/** Response schema (JSON Schema) for a full draft. */
export const DRAFT_SCHEMA = {
  type: "object",
  properties: {
    needs_info: { type: "boolean", description: "True when essential facts for this article type are missing." },
    questions: { type: "array", items: { type: "string" }, description: "Up to 4 short questions for the editor when needs_info is true." },
    headline: { type: "string", description: "News headline, at most 100 characters, sentence case, no full stop." },
    summary: { type: "string", description: "One or two sentences, at most 260 characters." },
    body: { type: "string", description: "Article body: plain-text paragraphs separated by a blank line." },
    category: { type: "string", enum: [...AI_CATEGORIES] },
    seo_title: { type: "string", description: "Search title, at most 60 characters." },
    meta_description: { type: "string", description: "Search snippet, 120–155 characters." },
    slug: { type: "string", description: "Lowercase web address words joined by hyphens, at most 70 characters." },
    photos: {
      type: "array",
      description: "One entry per attached photo, in the same order.",
      items: {
        type: "object",
        properties: {
          alt: { type: "string", description: "What the photo shows, for screen readers, at most 150 characters. No names unless the notes identify the person." },
          caption: { type: "string", description: "Short caption, at most 160 characters, factual." },
        },
        required: ["alt", "caption"],
      },
    },
    facts_used: { type: "array", items: { type: "string" }, description: "The verified facts or notes the story relies on." },
    to_confirm: { type: "array", items: { type: "string" }, description: "Details the editor should check or could add before publishing." },
    suggested_team_keys: { type: "array", items: { type: "string" }, description: "Keys (T…) of teams that the story is clearly about. Empty if unsure." },
    suggested_competition_key: { type: "string", description: "Key (C…) of the competition, or empty if unsure." },
    suggested_match_key: { type: "string", description: "Key (M…) of the match, or empty if unsure." },
  },
  required: ["needs_info", "questions", "headline", "summary", "body", "category", "seo_title", "meta_description", "slug", "photos", "facts_used", "to_confirm"],
} as const;

export const TRANSFORM_SCHEMA = {
  type: "object",
  properties: { text: { type: "string" } },
  required: ["text"],
} as const;

/** "Galacticos 2–1 Lions (FT)" style score line. */
const scoreLine = (m: NonNullable<AiFacts["match"]>) =>
  m.score ? `${m.home} ${m.score.home}–${m.score.away} ${m.away}` : null;

/** The VERIFIED FACTS block (only data from official records). */
export function factsBlock(f: AiFacts): string {
  const lines = [`- Today's date: ${f.today}`];
  if (f.match) {
    const m = f.match;
    lines.push(`- Match: ${m.home} v ${m.away}`);
    lines.push(`- Competition: ${m.competition}${m.round ? ` (${m.round})` : ""}`);
    lines.push(`- Date and kick-off: ${m.date}, ${m.kickoff} WAT`);
    lines.push(`- Venue: ${m.venue ?? "not confirmed in the record"}`);
    lines.push(`- Match status: ${m.status}`);
    const s = scoreLine(m);
    if (s) lines.push(`- ${m.status === "Full time" ? "Final score" : "Current score"}: ${s}`);
    if (m.halfTime) lines.push(`- Half-time: ${m.home} ${m.halfTime.home}–${m.halfTime.away} ${m.away}`);
    if (m.events.length) lines.push(`- Recorded events: ${m.events.join("; ")}`);
    else if (m.status === "Full time") lines.push("- Recorded events: none recorded (do not name scorers)");
    if (m.timingUnreliable)
      lines.push("- IMPORTANT: every goal in the record is stamped at the 90th minute or later. These goals were logged after the final whistle, so their minutes are NOT real. Do not mention goal minutes, the half-time score, a goalless spell or a late finish; just report who scored (if named) and the result.");
    if (m.goalsIncomplete)
      lines.push("- IMPORTANT: not every goal was logged. The half-time score, when the goals came and who scored the unlogged goals are UNKNOWN. Do not state or imply any of them, and do not describe how the match unfolded.");
  } else if (f.competition) {
    lines.push(`- Competition: ${f.competition}`);
  }
  if (f.teams.length) lines.push(`- Teams in this story: ${f.teams.join(", ")}`);
  if (f.players.length) lines.push(`- Players in this story (names confirmed by the editor; do not match them to faces): ${f.players.join(", ")}`);
  return lines.join("\n");
}

function candidatesBlock(c: AiCandidates): string {
  const part = (title: string, xs: { key: string; name: string }[]) => (xs.length ? `${title}:\n${xs.map((x) => `${x.key}: ${x.name}`).join("\n")}` : "");
  return [part("Teams", c.teams), part("Competitions", c.competitions), part("Matches", c.matches)].filter(Boolean).join("\n\n");
}

export interface GenerateInput {
  type: ArticleType;
  length: ArticleLength;
  notes: string;
  photoCount: number;
}

/** The user turn for a full draft (photos are attached separately, in order). */
export function generatePrompt(input: GenerateInput, facts: AiFacts, cand: AiCandidates): string {
  const t = ARTICLE_TYPES[input.type];
  return [
    `ARTICLE TYPE: ${t.label}. ${t.guide}`,
    `LENGTH: ${LENGTHS[input.length].words}.`,
    `PHOTOS: ${input.photoCount ? `${input.photoCount} attached, numbered 1–${input.photoCount} in the order given. Return exactly ${input.photoCount} photo entries.` : "none attached. Return an empty photos list."}`,
    `VERIFIED FACTS (from EKSU Sports Hub official records):\n${factsBlock(facts)}`,
    `EDITOR NOTES (written by the news editor; you may treat them as facts):\n${input.notes.trim() || "(none)"}`,
    `LINK SUGGESTIONS — only suggest a key when the story is clearly about it:\n${candidatesBlock(cand) || "(none)"}`,
    input.type === "AUTO" ? "Choose the category that best fits the story." : `Suggested category for this type: ${t.category}.`,
  ].join("\n\n");
}

export interface TransformInput {
  field: TransformField;
  op: TransformOp;
  notes: string;
  current: { title: string; summary: string; body: string };
}

const FIELD_LABEL: Record<TransformField, string> = { title: "headline", summary: "summary", body: "article body" };
const FIELD_RULE: Record<TransformField, string> = {
  title: "Return one headline, at most 100 characters, no full stop.",
  summary: "Return one or two sentences, at most 260 characters.",
  body: "Return the full body as plain-text paragraphs separated by one blank line.",
};

/** The user turn for editing one section; the rest of the story is context only. */
export function transformPrompt(input: TransformInput, facts: AiFacts): string {
  const c = input.current;
  return [
    `TASK: ${TRANSFORM_OPS[input.op]} Work only on the ${FIELD_LABEL[input.field]}. ${FIELD_RULE[input.field]}`,
    `VERIFIED FACTS (from EKSU Sports Hub official records):\n${factsBlock(facts)}`,
    `EDITOR NOTES:\n${input.notes.trim() || "(none)"}`,
    `CURRENT STORY (written or approved by the editor — keep its facts):\nHeadline: ${c.title || "(empty)"}\nSummary: ${c.summary || "(empty)"}\nBody:\n${c.body || "(empty)"}`,
    `Return JSON {"text": "..."} containing only the new ${FIELD_LABEL[input.field]}.`,
  ].join("\n\n");
}

/* ------------------------------------------------------------------ */
/* Checking what comes back                                            */
/* ------------------------------------------------------------------ */

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "");
const strList = (v: unknown, n: number, max: number) =>
  Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, n) : [];

/** Plain text only: strips markdown the model may still add (#, **, bullets). */
export function plainBody(s: string): string {
  return s
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((p) =>
      p
        .replace(/^#{1,6}\s+/gm, "")
        .replace(/\*\*(.+?)\*\*/g, "$1")
        .replace(/__(.+?)__/g, "$1")
        .replace(/^\s*[-*•]\s+/gm, "")
        .replace(/[ \t]+/g, " ")
        .trim(),
    )
    .filter(Boolean)
    .join("\n\n");
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const noEndStop = (s: string) => s.replace(/[.]+$/, "");

/** Web address words: lowercase letters, digits and single hyphens. */
export function slugify(s: string, max = 80): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
}

/** Clips at a word boundary so SEO text never ends mid-word. */
export function clip(s: string, max: number): string {
  const t = oneLine(s);
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  const at = cut.lastIndexOf(" ");
  return (at > max * 0.6 ? cut.slice(0, at) : t.slice(0, max)).replace(/[\s,;:–-]+$/, "");
}

/** Validates a model draft. Throws if it is not usable JSON of the right shape. */
export function parseDraft(raw: string | undefined, photoCount: number, cand: AiCandidates): AiDraft {
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(raw ?? "");
  } catch {
    throw new Error("BAD_OUTPUT");
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("BAD_OUTPUT");
  const body = plainBody(str(v.body, 20000));
  const headline = noEndStop(oneLine(str(v.headline, 140)));
  const needsInfo = v.needs_info === true || !headline || !body;
  const category = (AI_CATEGORIES as readonly string[]).includes(String(v.category)) ? (v.category as AiCategory) : "UPDATE";
  const photosIn = Array.isArray(v.photos) ? v.photos : [];
  const photos = Array.from({ length: photoCount }, (_, i) => {
    const p = (photosIn[i] ?? {}) as Record<string, unknown>;
    return { alt: oneLine(str(p.alt, 200)), caption: oneLine(str(p.caption, 300)) };
  });
  const pick = (xs: { key: string; id: string }[], key: unknown) => xs.find((x) => x.key === String(key ?? "").trim())?.id ?? null;
  const teamIds = [...new Set(strList(v.suggested_team_keys, 10, 10).map((k) => pick(cand.teams, k)).filter((x): x is string => Boolean(x)))];
  const questions = strList(v.questions, 4, 200);
  return {
    needsInfo,
    questions: needsInfo && !questions.length ? ["Add a few more details about the event in the notes (who, what, when, where)."] : questions,
    headline,
    summary: oneLine(str(v.summary, 300)),
    body,
    category,
    seoTitle: clip(str(v.seo_title, 200) || headline, 70),
    metaDescription: clip(str(v.meta_description, 400) || str(v.summary, 400), 160),
    slug: slugify(str(v.slug, 120) || headline, 70),
    photos,
    factsUsed: strList(v.facts_used, 12, 200),
    toConfirm: strList(v.to_confirm, 8, 200),
    suggested: { teamIds, competitionId: pick(cand.competitions, v.suggested_competition_key), matchId: pick(cand.matches, v.suggested_match_key) },
  };
}

/** Validates a one-section edit. */
export function parseTransform(raw: string | undefined, field: TransformField): string {
  let v: unknown;
  try {
    v = JSON.parse(raw ?? "");
  } catch {
    throw new Error("BAD_OUTPUT");
  }
  const text = str((v as { text?: unknown })?.text, TRANSFORM_FIELDS[field]);
  if (!text) throw new Error("BAD_OUTPUT");
  return field === "body" ? plainBody(text) : field === "title" ? noEndStop(oneLine(text)) : oneLine(text);
}

/* ------------------------------------------------------------------ */
/* Request validation (the browser's JSON body)                        */
/* ------------------------------------------------------------------ */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHOTO_PATH = /^posts\/[a-z0-9-]{1,90}\/[A-Za-z0-9_-]{8,64}\.(jpg|png|webp)$/;
const uuidOrNull = (v: unknown) => (typeof v === "string" && UUID.test(v) ? v : null);
const uuids = (v: unknown, n: number) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && UUID.test(x)))].slice(0, n) : []);

export interface AiRequestBase {
  notes: string;
  matchId: string | null;
  competitionId: string | null;
  teamIds: string[];
  playerIds: string[];
  /** The story category chosen in the form (interviews and spotlights are about one person). */
  category?: string;
}
export type AiRequest =
  | (AiRequestBase & { action: "generate"; type: ArticleType; length: ArticleLength; photos: string[] })
  | (AiRequestBase & { action: "transform"; field: TransformField; op: TransformOp; current: { title: string; summary: string; body: string } });

/** Returns the request or an error message for the editor. */
export function parseAiRequest(raw: unknown): AiRequest | string {
  if (!raw || typeof raw !== "object") return "The request could not be read.";
  const r = raw as Record<string, unknown>;
  const notes = typeof r.notes === "string" ? r.notes.trim() : "";
  if (notes.length > NEWS_AI_NOTES_MAX) return `Keep the notes under ${NEWS_AI_NOTES_MAX} characters.`;
  const base: AiRequestBase = {
    notes,
    matchId: uuidOrNull(r.matchId),
    competitionId: uuidOrNull(r.competitionId),
    teamIds: uuids(r.teamIds, 10),
    playerIds: uuids(r.playerIds, 20),
    category: typeof r.category === "string" ? r.category.slice(0, 40) : "",
  };
  if (r.action === "generate") {
    if (!(typeof r.type === "string" && r.type in ARTICLE_TYPES)) return "Choose an article type.";
    if (!(typeof r.length === "string" && r.length in LENGTHS)) return "Choose an article length.";
    const photos = Array.isArray(r.photos) ? r.photos.filter((p): p is string => typeof p === "string") : [];
    if (photos.some((p) => !PHOTO_PATH.test(p))) return "One of the photos is not a story photo. Remove it and try again.";
    if (!photos.length && !notes && !base.matchId) return "Add a photo, a short note or a match first, so the AI has something to write about.";
    return { ...base, action: "generate", type: r.type as ArticleType, length: r.length as ArticleLength, photos: photos.slice(0, NEWS_AI_MAX_PHOTOS) };
  }
  if (r.action === "transform") {
    if (!(typeof r.field === "string" && r.field in TRANSFORM_FIELDS)) return "Choose what to change.";
    if (!(typeof r.op === "string" && r.op in TRANSFORM_OPS)) return "Choose how to change it.";
    const c = (r.current ?? {}) as Record<string, unknown>;
    const current = { title: str(c.title, 140), summary: str(c.summary, 300), body: str(c.body, 20000) };
    const field = r.field as TransformField;
    if (r.op !== "regenerate" && !current[field]) return "There is nothing to change yet. Write or generate that section first.";
    if (!current.title && !current.body && !notes && !base.matchId) return "Write or generate the story first.";
    return { ...base, action: "transform", field, op: r.op as TransformOp, current };
  }
  return "Unknown action.";
}

/* ------------------------------------------------------------------ */
/* Mock (development only, clearly labelled)                           */
/* ------------------------------------------------------------------ */

/** A labelled stand-in draft for testing the editor without a Gemini key. */
export function mockDraft(input: GenerateInput, facts: AiFacts): AiDraft {
  const m = facts.match;
  const s = m ? scoreLine(m) : null;
  const subject = m ? `${m.home} v ${m.away}` : facts.teams[0] ?? "EKSU sports";
  const needsInfo = input.type === "REPORT" && !s;
  const body = needsInfo
    ? ""
    : [
        "MOCK DRAFT — written by the test stand-in, not by Gemini. Replace before publishing.",
        m ? `${m.home} and ${m.away} meet in the ${m.competition} on ${m.date} at ${m.kickoff} WAT${m.venue ? ` at ${m.venue}` : ""}.` : `${subject} is the subject of this ${ARTICLE_TYPES[input.type].label.toLowerCase()}.`,
        s ? `The record shows ${s}.` : "No result is recorded yet.",
        input.notes ? `Editor notes: ${oneLine(input.notes).slice(0, 300)}` : "No editor notes were supplied.",
      ].join("\n\n");
  return {
    needsInfo,
    questions: needsInfo ? ["What was the final score?", "Who scored, and in which minutes?"] : [],
    headline: needsInfo ? "" : `[MOCK] ${ARTICLE_TYPES[input.type].label}: ${subject}`,
    summary: needsInfo ? "" : `[MOCK] Test summary for ${subject}.`,
    body,
    category: ARTICLE_TYPES[input.type].category,
    seoTitle: clip(`[MOCK] ${subject}`, 70),
    metaDescription: clip(`[MOCK] Test meta description for ${subject} on EKSU Sports Hub.`, 160),
    slug: slugify(`mock ${subject}`, 70),
    photos: Array.from({ length: input.photoCount }, (_, i) => ({ alt: `[MOCK] Photo ${i + 1} description`, caption: `[MOCK] Caption ${i + 1}` })),
    factsUsed: factsBlock(facts).split("\n").map((l) => l.replace(/^- /, "")),
    toConfirm: ["This is a mock draft: set GEMINI_API_KEY to get real drafts."],
    suggested: { teamIds: [], competitionId: null, matchId: null },
  };
}

/** Labelled stand-in for one-section edits. */
export function mockTransform(input: TransformInput): string {
  const cur = input.current[input.field];
  const tag = `[MOCK ${input.op}]`;
  if (input.field === "body") return `${tag} Not written by Gemini.\n\n${cur || "Fresh body text."}`;
  return clip(`${tag} ${cur || "Fresh text"}`, input.field === "title" ? 100 : 260);
}
