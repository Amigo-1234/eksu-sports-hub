/**
 * Public player profiles: readable, stable addresses and name → profile links.
 *
 * Address: /players/<name>-<first 8 characters of the player id>, e.g.
 * /players/peter-abiodun-3f9a2c1d. The id part keeps players with the same
 * name apart and survives a name change (old links redirect to the new
 * address). If two public players ever share the first 8 characters, both
 * use their full id instead.
 */

export interface PublicPlayer {
  id: string;
  name: string;
  teamId: string;
  shirtNumber: number | null;
  position: string | null;
  captain: boolean;
  /** Latest change to the player or their match record (sitemap lastmod). */
  lastActivityAt: string | null;
}

export const POSITION_NAMES: Record<string, string> = { GK: "Goalkeeper", DF: "Defender", MF: "Midfielder", FW: "Forward" };

export function slugifyName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

const HEX = /^[0-9a-f]+$/;

/** id part for each player: 8 characters unless that prefix is shared, then the full id. */
export function idKeys(ids: Iterable<string>): Map<string, string> {
  const unique = [...new Set(ids)];
  const count = new Map<string, number>();
  unique.forEach((id) => count.set(id.slice(0, 8), (count.get(id.slice(0, 8)) ?? 0) + 1));
  return new Map(unique.map((id) => [id, count.get(id.slice(0, 8))! > 1 ? id : id.slice(0, 8)]));
}

export function playerSlug(name: string, idKey: string): string {
  return `${slugifyName(name) || "player"}-${idKey}`;
}

/** The id part of a profile address (8 hex characters or a full uuid), or null. */
export function idKeyFromSlug(slug: string): string | null {
  const s = decodeURIComponent(slug).toLowerCase();
  const full = s.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/);
  if (full) return full[1];
  const short = s.match(/(?:^|-)([0-9a-f]{8})$/);
  return short && HEX.test(short[1]) ? short[1] : null;
}

export const normalName = (name: string) => name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

/** Everything pages need to link players: one entry per public player. */
export interface PlayerDirectory {
  byId: Map<string, { player: PublicPlayer; teams: PublicPlayer[]; path: string }>;
  /** "teamId|name" → profile path; only when the name is unique within that team. */
  byTeamName: Map<string, string>;
}

export function buildDirectory(rows: PublicPlayer[]): PlayerDirectory {
  const keys = idKeys(rows.map((r) => r.id));
  const byId: PlayerDirectory["byId"] = new Map();
  for (const r of rows) {
    const entry = byId.get(r.id);
    if (entry) entry.teams.push(r);
    else byId.set(r.id, { player: r, teams: [r], path: `/players/${playerSlug(r.name, keys.get(r.id)!)}` });
  }
  const seen = new Map<string, string | null>();
  for (const r of rows) {
    const k = `${r.teamId}|${normalName(r.name)}`;
    const path = byId.get(r.id)!.path;
    seen.set(k, seen.has(k) && seen.get(k) !== path ? null : path);
  }
  const byTeamName = new Map([...seen].filter((e): e is [string, string] => e[1] !== null));
  return { byId, byTeamName };
}

export type DirectoryEntry = { player: PublicPlayer; teams: PublicPlayer[]; path: string };
const sortedCache = new WeakMap<PlayerDirectory, DirectoryEntry[]>();

/** Every player A to Z (then by address, so the order never changes between pages). Sorted once per directory. */
export function sortedPlayers(dir: PlayerDirectory): DirectoryEntry[] {
  let list = sortedCache.get(dir);
  if (!list) {
    const order = new Intl.Collator("en", { sensitivity: "base" });
    list = [...dir.byId.values()].sort((a, b) => order.compare(a.player.name, b.player.name) || (a.path < b.path ? -1 : 1));
    sortedCache.set(dir, list);
  }
  return list;
}

/** Players whose name contains every word of `q` (accents and case ignored), and who play for `teamId` when given. */
export function filterPlayers(list: DirectoryEntry[], { q = "", teamId }: { q?: string; teamId?: string }): DirectoryEntry[] {
  const words = slugifyName(q).split("-").filter(Boolean);
  if (q.trim() && words.length === 0) return [];
  return list.filter((e) => (!teamId || e.teams.some((t) => t.teamId === teamId)) && (words.length === 0 || words.every((w) => slugifyName(e.player.name).includes(w))));
}

/** Profile path for a name shown for a team (scorers, squads, line-ups), if any. */
export function playerHref(dir: PlayerDirectory | null | undefined, teamId: string | null | undefined, name: string | null | undefined): string | undefined {
  if (!dir || !teamId || !name) return undefined;
  return dir.byTeamName.get(`${teamId}|${normalName(name)}`);
}

/** Find a public player from the id part of an address. */
export function findByIdKey(dir: PlayerDirectory, key: string) {
  if (key.length > 8) return dir.byId.get(key) ?? null;
  const hits = [...dir.byId.values()].filter((e) => e.player.id.startsWith(key));
  return hits.length === 1 ? hits[0] : null;
}

/**
 * Public players named in a text: full names only (two or more words), and
 * only names that belong to exactly one public player, so a link never points
 * at the wrong person. Matching is whole-word and case-insensitive.
 */
export function mentionedPlayers(dir: PlayerDirectory, text: string): { name: string; href: string }[] {
  const owners = new Map<string, Set<string>>();
  const display = new Map<string, string>();
  for (const e of dir.byId.values()) {
    const n = normalName(e.player.name);
    if (n.split(" ").length < 2 || n.length < 6) continue;
    owners.set(n, (owners.get(n) ?? new Set()).add(e.path));
    display.set(n, e.player.name.trim().replace(/\s+/g, " "));
  }
  const hay = ` ${normalName(text).replace(/[^\p{L}\p{N}' ]+/gu, " ")} `;
  const out: { name: string; href: string }[] = [];
  for (const [n, paths] of owners) {
    if (paths.size !== 1) continue;
    const clean = n.replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/g, " ").trim();
    if (clean && hay.includes(` ${clean} `)) out.push({ name: display.get(n) ?? n, href: [...paths][0] });
  }
  return out;
}

export type TextPart = string | { text: string; href: string };

/** Split a paragraph so the first mention of each player becomes a link. */
export function linkMentions(paragraph: string, mentions: { name: string; href: string }[], used = new Set<string>()): TextPart[] {
  let parts: TextPart[] = [paragraph];
  for (const m of [...mentions].sort((a, b) => b.name.length - a.name.length)) {
    if (used.has(m.href)) continue;
    const words = m.name.split(" ").map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${words.join("\\s+")})(?=$|[^\\p{L}\\p{N}])`, "iu");
    parts = parts.flatMap((part) => {
      if (typeof part !== "string" || used.has(m.href)) return [part];
      const hit = re.exec(part);
      if (!hit) return [part];
      used.add(m.href);
      const start = hit.index + hit[1].length;
      const end = start + hit[2].length;
      return [part.slice(0, start), { text: part.slice(start, end), href: m.href }, part.slice(end)].filter((x) => x !== "");
    });
  }
  return parts;
}
