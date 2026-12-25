/** Announcement Card designer: the card's content, defaults and limits (shared by editor and server). */
export type CardAccent = "maroon" | "navy" | "green" | "gold";

export interface AnnouncementContent {
  kicker: string;
  title: string;
  subtitle: string;
  body: string;
  bullets: string;
  date: string;
  time: string;
  venue: string;
  cta: string;
  contact: string;
  issuedBy: string;
  issuedRole: string;
  footer: string;
  accent: CardAccent;
}

export const ACCENTS: Record<CardAccent, { label: string; main: string; dark: string; tint: string }> = {
  maroon: { label: "EKSU maroon", main: "#761530", dark: "#4a0d1e", tint: "#f8eef1" },
  navy: { label: "Midnight blue", main: "#16315f", dark: "#0c1d3d", tint: "#eef2f9" },
  green: { label: "Pitch green", main: "#17633a", dark: "#0d3f24", tint: "#edf6f0" },
  gold: { label: "Gold", main: "#a8761c", dark: "#6e4c10", tint: "#fbf5e8" },
};

export const LIMITS: Record<keyof Omit<AnnouncementContent, "accent">, number> = {
  kicker: 40,
  title: 120,
  subtitle: 200,
  body: 2000,
  bullets: 800,
  date: 60,
  time: 40,
  venue: 100,
  cta: 60,
  contact: 120,
  issuedBy: 80,
  issuedRole: 80,
  footer: 200,
};

export const DEFAULT_CONTENT: AnnouncementContent = {
  kicker: "Official announcement",
  title: "Announcement title",
  subtitle: "",
  body: "Write the main announcement here. Keep it clear and short: what is happening, who it affects and what people should do.",
  bullets: "",
  date: "",
  time: "",
  venue: "",
  cta: "",
  contact: "",
  issuedBy: "EKSU Sports Hub",
  issuedRole: "Management",
  footer: "",
  accent: "maroon",
};

/** Accept only known fields, trimmed to their limits. */
export function cleanContent(raw: unknown): AnnouncementContent {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out = { ...DEFAULT_CONTENT };
  for (const k of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    out[k] = typeof r[k] === "string" ? (r[k] as string).slice(0, LIMITS[k]) : "";
  }
  out.accent = typeof r.accent === "string" && r.accent in ACCENTS ? (r.accent as CardAccent) : "maroon";
  return out;
}

export type CardFormatId = "a4" | "portrait" | "square";
/** Design sizes in CSS pixels; exports are drawn at 2× for sharpness. A4 is 210×297 mm (≈ 300 dpi at 2×). */
export const CARD_FORMATS: Record<CardFormatId, { label: string; width: number; height: number; hint: string }> = {
  a4: { label: "A4 (print)", width: 1240, height: 1754, hint: "2480 × 3508 px · prints on A4" },
  portrait: { label: "Social (4:5)", width: 1080, height: 1350, hint: "2160 × 2700 px · Instagram, WhatsApp, Facebook" },
  square: { label: "Square (1:1)", width: 1080, height: 1080, hint: "2160 × 2160 px · any feed" },
};
