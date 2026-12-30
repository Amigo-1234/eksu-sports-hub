import "server-only";
import { fixtureSides, searchTerm, SEARCH_MIN, type SearchGroup } from "../search";
import { formatWatDateTime } from "../time";
import { adminDb } from "./db";

/* eslint-disable @typescript-eslint/no-explicit-any -- PostgREST rows are mapped explicitly below. */

const EACH = 5;

/**
 * Global admin search. Runs as the signed-in admin (RLS applies) and returns
 * names only: never student numbers, contact details, notes or drafts' text.
 * Each part is best effort, so one slow or refused table does not empty the rest.
 */
export async function searchAdmin(raw: string): Promise<SearchGroup[]> {
  const { db } = await adminDb();
  const term = searchTerm(raw);
  if (term.length < SEARCH_MIN) return [];
  const like = `%${term}%`;
  const sides = fixtureSides(term);
  const read = async (q: PromiseLike<{ data: unknown; error: unknown }>): Promise<any[]> => {
    try {
      const r = await q;
      return r.error || !Array.isArray(r.data) ? [] : r.data;
    } catch {
      return [];
    }
  };
  const teamsLike = (s: string) => db.from("teams").select("id, name, short_name, active").or(`name.ilike.%${s}%,short_name.ilike.%${s}%,code.ilike.${s}%`).order("active", { ascending: false }).order("name").limit(20);

  const [players, teams, other, competitions, news, media] = await Promise.all([
    read(db.from("players").select("id, display_name, squad_players(active, squad:squads(team:teams(short_name)))").ilike("display_name", like).order("display_name").limit(EACH)),
    read(teamsLike(sides[0] ?? term)),
    sides[1] ? read(teamsLike(sides[1])) : Promise.resolve([]),
    read(db.from("competitions").select("id, name, status, season:seasons(name)").or(`name.ilike.${like},short_name.ilike.${like}`).order("status").order("name").limit(EACH)),
    read(db.from("news_posts").select("id, title, status").ilike("title", like).order("updated_at", { ascending: false }).limit(EACH)),
    read(db.from("media_items").select("id, title, status").ilike("title", like).order("updated_at", { ascending: false }).limit(EACH)),
  ]);

  let matches: any[] = [];
  const a = teams.map((t) => t.id as string);
  const b = other.map((t) => t.id as string);
  if (a.length && (!sides[1] || b.length)) {
    const cols = "id, scheduled_at, status, home_score, away_score, home:teams!matches_home_team_id_fkey(short_name), away:teams!matches_away_team_id_fkey(short_name)";
    const pair = b.length
      ? `and(home_team_id.in.(${a}),away_team_id.in.(${b})),and(home_team_id.in.(${b}),away_team_id.in.(${a}))`
      : `home_team_id.in.(${a}),away_team_id.in.(${a})`;
    const now = new Date().toISOString();
    // The next ones first, then the latest played.
    const [next, last] = await Promise.all([
      read(db.from("matches").select(cols).or(pair).gte("scheduled_at", now).order("scheduled_at").limit(3)),
      read(db.from("matches").select(cols).or(pair).lt("scheduled_at", now).order("scheduled_at", { ascending: false }).limit(EACH)),
    ]);
    matches = [...next, ...last].slice(0, 6);
  }

  const lower = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");
  const groups: SearchGroup[] = [
    {
      title: "Players",
      icon: "shirt",
      items: players.map((p) => ({ href: `/admin/players/${p.id}`, label: p.display_name ?? "Unnamed player", detail: (p.squad_players ?? []).filter((s: any) => s.active && s.squad?.team).map((s: any) => s.squad.team.short_name)[0] ?? "No squad" })),
    },
    { title: "Teams", icon: "shield", items: sides[1] ? [] : teams.slice(0, EACH).map((t) => ({ href: `/admin/teams/${t.id}`, label: t.name, detail: t.active ? undefined : "Inactive" })) },
    {
      title: "Fixtures",
      icon: "calendar",
      items: matches.map((m) => ({
        href: `/admin/matches/${m.id}`,
        label: `${m.home.short_name} ${["SCHEDULED", "POSTPONED", "CANCELLED"].includes(m.status) ? "v" : `${m.home_score}–${m.away_score}`} ${m.away.short_name}`,
        detail: `${formatWatDateTime(m.scheduled_at)}${["POSTPONED", "CANCELLED", "ABANDONED"].includes(m.status) ? ` · ${lower(m.status)}` : ""}`,
      })),
    },
    { title: "Competitions", icon: "trophy", items: competitions.map((c) => ({ href: `/admin/competitions/${c.id}`, label: c.name, detail: [c.season?.name, c.status === "ACTIVE" ? null : lower(c.status)].filter(Boolean).join(" · ") })) },
    { title: "News", icon: "news", items: news.map((n) => ({ href: `/admin/news/${n.id}`, label: n.title, detail: lower(n.status) })) },
    { title: "Published media", icon: "image", items: media.map((n) => ({ href: `/admin/media/${n.id}`, label: n.title || "Untitled", detail: lower(n.status) })) },
  ];
  return groups.filter((g) => g.items.length);
}
