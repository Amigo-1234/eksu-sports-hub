/**
 * Turns a rough team sheet (WhatsApp list, notes, spreadsheet copy) into tidy
 * squad rows: name, shirt number, position, captain, matric number. Pure and
 * shared by the admin preview (browser) and the import action (server).
 *
 * Understands, in any mix:
 *   "Goalkeepers" / "GK:" / "Defenders:" headings (names may follow the colon)
 *   "1. Name" list numbering (ignored when the lines count 1, 2, 3…)
 *   shirt numbers: "#9", "No 9", "9 - Name", "Name 9", "(9)"
 *   positions: GK, DF, CB, LB, MF, CM, ST, FW, ATT, winger… and full words
 *   captain marks: (C), ©, captain, capt
 *   matric numbers: EKSU/21/1234, ENG/2021/045, 2101234567
 *   names stuck together: "DesmondAyomide" → "Desmond Ayomide"
 */

export type SquadPosition = "GK" | "DF" | "MF" | "FW";
export interface PastedPlayer {
  name: string;
  shirt: number | null;
  position: SquadPosition | null;
  captain: boolean;
  matric: string | null;
}

export const SQUAD_PASTE_MAX = 40;
const ORDER: Record<string, number> = { GK: 0, DF: 1, MF: 2, FW: 3 };

const POS_WORDS: [RegExp, SquadPosition][] = [
  [/^(gk|g\.k|goal ?keepers?|goalies?|keepers?)$/i, "GK"],
  [/^(df|def|defen[cs]e|defenders?|cb|lb|rb|lwb|rwb|centre ?backs?|center ?backs?|full ?backs?|backs?)$/i, "DF"],
  [/^(mf|mid|midfield|midfielders?|cm|cdm|dm|am|cam|lm|rm)$/i, "MF"],
  [/^(fw|fwd|att|attack|attackers?|forwards?|strikers?|st|cf|lw|rw|wingers?|wing)$/i, "FW"],
];

export function positionOf(word: string): SquadPosition | null {
  const w = word.replace(/[.:()[\]]/g, "").trim();
  for (const [re, p] of POS_WORDS) if (re.test(w)) return p;
  return null;
}

const CAPTAIN = /\((?:c|capt?\.?|captain)\)|©|\bcaptain\b|\bcapt\b\.?|\[c\]/gi;
const MATRIC = /\b(?:[A-Za-z]{2,}\s?\/\s?[\w/-]*\d[\w/-]*|\d{7,12})\b/;

function tidyName(raw: string): string {
  return raw
    .replace(/([a-z])([A-Z])/g, "$1 $2") // DesmondAyomide → Desmond Ayomide
    .replace(/[^\p{L}\p{M}'’.\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[-.'\s]+|[-.\s]+$/g, "")
    .split(" ")
    .map((w) => (w.length > 1 && w === w.toUpperCase()) || w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w)
    .join(" ");
}

/** One chunk of text that should be a single player. */
function parseChunk(chunk: string, section: SquadPosition | null, listIndex: boolean): PastedPlayer | null {
  let s = chunk.replace(/[•▪●◦*_~`|]/g, " ").replace(/\p{Extended_Pictographic}/gu, " ").trim();
  if (listIndex) s = s.replace(/^\d{1,2}\s*[.)]\s*/, "");
  let captain = false;
  s = s.replace(CAPTAIN, () => {
    captain = true;
    return " ";
  });
  let matric: string | null = null;
  const m = s.match(MATRIC);
  if (m && /\d/.test(m[0]) && positionOf(m[0]) === null) {
    matric = m[0].replace(/\s+/g, "").toUpperCase();
    s = s.replace(m[0], " ");
  }
  let shirt: number | null = null;
  const num = s.match(/(?:#|\bno\.?\s*|\bjersey\s*|\bshirt\s*)(\d{1,2})\b/i) ?? s.match(/\((\d{1,2})\)/) ?? s.match(/^\s*(\d{1,2})\s*[-–:.)]?\s+/) ?? s.match(/(?:^|[\s,;\t])(\d{1,2})(?=[\s,;\t]|$)/);
  if (num) {
    const n = Number(num[1]);
    if (n >= 1 && n <= 99) shirt = n;
    s = s.replace(num[0], " ");
  }
  let position = section;
  const words = s.split(/[\s,;/–-]+/).filter(Boolean);
  const kept: string[] = [];
  for (const w of words) {
    const p = positionOf(w);
    if (p && (w.length <= 4 || /keeper|defend|midfield|forward|striker|winger|attack/i.test(w))) position = p;
    else kept.push(w);
  }
  const name = tidyName(kept.join(" "));
  if (!/\p{L}.*\p{L}/u.test(name) || name.length > 80) return null;
  return { name, shirt, position, captain, matric };
}

/** Parse a pasted list into tidy rows, ordered GK → DF → MF → FW, then shirt number. */
export function parseSquadPaste(text: string): { players: PastedPlayer[]; skipped: string[] } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // "1. …, 2. …, 3. …" is list numbering, not shirt numbers.
  const leading = lines.map((l) => l.match(/^(\d{1,2})\s*[.)]\s/)?.[1]).filter(Boolean).map(Number);
  const listIndex = leading.length >= 3 && leading.every((n, i) => n === i + 1);

  const players: PastedPlayer[] = [];
  const skipped: string[] = [];
  let section: SquadPosition | null = null;
  for (const line of lines) {
    const head = line.match(/^[^\p{L}]*([\p{L} .]+?)\s*[:：-]\s*(.*)$/u);
    const headPos = head ? positionOf(head[1]) : positionOf(line.replace(/[^\p{L} ]/gu, "").trim());
    if (headPos && (!head || positionOf(head[1]))) {
      section = headPos;
      const rest = head?.[2]?.trim();
      if (!rest) continue;
      for (const part of rest.split(/[,;]/)) {
        const p = parseChunk(part, section, false);
        if (p) players.push(p);
      }
      continue;
    }
    // "Name, matric, 9, GK" (spreadsheet/CSV style) stays one player; "A, B, C" names become several.
    const parts = line.split(/[,;\t]/).map((x) => x.trim()).filter(Boolean);
    const csvLike = parts.length > 1 && parts.slice(1).some((x) => /\d/.test(x) || positionOf(x) || /^\(?c\)?$/i.test(x));
    const chunks = csvLike || parts.length <= 1 ? [line] : parts;
    for (const c of chunks) {
      const p = parseChunk(c, section, listIndex);
      if (p) players.push(p);
      else if (c.replace(/[^\p{L}\d]/gu, "")) skipped.push(c);
    }
  }
  players.sort((a, b) => (ORDER[a.position ?? ""] ?? 9) - (ORDER[b.position ?? ""] ?? 9) || (a.shirt ?? 100) - (b.shirt ?? 100) || a.name.localeCompare(b.name));
  return { players: players.slice(0, SQUAD_PASTE_MAX), skipped };
}

/** Problems that would stop an import; empty when the rows are ready. */
export function squadPasteIssues(rows: PastedPlayer[], takenShirts: number[] = []): string[] {
  const out: string[] = [];
  const seen = new Map<number, string>();
  for (const n of takenShirts) seen.set(n, "an existing squad member");
  const names = new Set<string>();
  for (const r of rows) {
    if (r.shirt == null) out.push(`${r.name} needs a shirt number.`);
    else if (seen.has(r.shirt)) out.push(`Shirt ${r.shirt} is used twice (${r.name} and ${seen.get(r.shirt)}).`);
    else seen.set(r.shirt, r.name);
    const key = r.name.toLowerCase();
    if (names.has(key)) out.push(`${r.name} appears twice.`);
    names.add(key);
  }
  if (rows.filter((r) => r.captain).length > 1) out.push("Only one captain per squad.");
  return out;
}
