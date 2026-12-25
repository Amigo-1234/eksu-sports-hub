import type { Metadata } from "next";
import Link from "next/link";
import { TeamCrest } from "@/components/team/TeamCrest";
import { IntentLink } from "@/components/ui/IntentLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pager } from "@/components/ui/Pager";
import { SearchIcon } from "@/components/ui/icons";
import { getPlayerDirectory, getTeams } from "@/lib/data";
import { param } from "@/lib/filters";
import { listHref, pageCount, pageParam } from "@/lib/paging";
import { filterPlayers, POSITION_NAMES, sortedPlayers } from "@/lib/players";
import { SITE_NAME, teamPath } from "@/lib/seo";

const PAGE_SIZE = 48;

export async function generateMetadata({ searchParams }: PageProps<"/players">): Promise<Metadata> {
  const sp = await searchParams;
  const page = pageParam(sp.page);
  const filtered = Boolean(param(sp.q) || param(sp.team));
  return {
    title: { absolute: `EKSU Football Players — Squads & Player Profiles${page > 1 ? ` (page ${page})` : ""} | ${SITE_NAME}` },
    description:
      "Find EKSU football players by name or team: profiles with squad numbers, positions, appearances, goals, assists and cards from matches recorded on EKSU Sports Hub.",
    alternates: { canonical: filtered ? "/players" : listHref("/players", { page }) },
    ...(param(sp.q) ? { robots: { index: false, follow: true } } : {}),
  };
}

/**
 * Every public player profile, A to Z, 48 a page, with name search and a team
 * filter. All pages are plain links, so every profile can be reached (and
 * crawled) without JavaScript; the sitemap lists them all too.
 */
export default async function PlayersPage({ searchParams }: PageProps<"/players">) {
  const sp = await searchParams;
  const q = (param(sp.q) ?? "").trim().slice(0, 60);
  const [dir, teams] = await Promise.all([getPlayerDirectory(), getTeams()]);
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const all = sortedPlayers(dir);
  const withPlayers = new Set(all.flatMap((e) => e.teams.map((t) => t.teamId)));
  const squads = teams.filter((t) => withPlayers.has(t.id)).sort((a, b) => a.name.localeCompare(b.name));
  const team = squads.find((t) => (t.slug ?? t.id) === param(sp.team));
  const found = filterPlayers(all, { q, teamId: team?.id });
  const page = pageParam(sp.page);
  const pages = pageCount(found.length, PAGE_SIZE);
  const shown = found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const teamKey = team ? (team.slug ?? team.id) : null;

  return (
    <div>
      <PageHeader title="Players" subtitle={`${all.length.toLocaleString("en-NG")} player profiles from ${squads.length} EKSU football teams`} />
      <form action="/players" role="search" className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_16rem_auto]">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search by name"
          aria-label="Player name"
          className="col-span-2 h-11 min-w-0 rounded-xl border border-line-strong bg-surface px-3.5 text-[16px] sm:col-span-1"
        />
        <select name="team" defaultValue={teamKey ?? ""} aria-label="Team" className="h-11 min-w-0 rounded-xl border border-line-strong bg-surface px-3 text-[16px]">
          <option value="">All teams</option>
          {squads.map((t) => (
            <option key={t.id} value={t.slug ?? t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <button type="submit" className="inline-flex h-11 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-bold text-surface">
          <SearchIcon size={16} /> Find
        </button>
      </form>

      <div className="mt-4 mb-2 flex min-h-8 flex-wrap items-center justify-between gap-x-3 px-1">
        <h2 className="flex min-w-0 items-center gap-2 font-display text-[19px] leading-none font-bold tracking-[0.02em] uppercase">
          {team && <TeamCrest team={team} size="sm" />}
          <span className="truncate">{q ? `Results for “${q}”` : team ? team.name : "All players"}</span>
        </h2>
        <p className="text-[13px] text-ink-muted" role="status">
          {found.length.toLocaleString("en-NG")} {found.length === 1 ? "player" : "players"}
          {team && !q && (
            <>
              {" · "}
              <Link href={teamPath(team)} className="font-semibold text-brand-fg hover:underline">
                Team page
              </Link>
            </>
          )}
          {(q || team) && (
            <>
              {" · "}
              <Link href="/players" className="font-semibold text-brand-fg hover:underline">
                Show all
              </Link>
            </>
          )}
        </p>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          title={all.length === 0 ? "No player profiles yet" : "No players found"}
          description={all.length === 0 ? "Profiles appear here once squads are registered." : "Check the spelling, or try part of the name."}
          action={all.length === 0 ? undefined : { href: "/players", label: "Show all players" }}
        />
      ) : (
        <ul className="grid gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((e) => {
            // Shown for the filtered team, else the player's first team.
            const p = (team && e.teams.find((t) => t.teamId === team.id)) || e.player;
            const t = teamById.get(p.teamId);
            return (
              <li key={e.path} className="bg-surface">
                <IntentLink href={e.path} className="flex h-16 items-center gap-3 px-3 transition-colors hover:bg-subtle focus-visible:-outline-offset-2">
                  {t && <TeamCrest team={t} size="sm" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{p.name}</span>
                    <span className="block truncate text-xs text-ink-muted">
                      {t?.name}
                      {p.position ? ` · ${POSITION_NAMES[p.position] ?? p.position}` : ""}
                    </span>
                  </span>
                  {p.shirtNumber != null && (
                    <span className="font-display text-lg font-bold text-ink-faint tabular-nums">
                      <span className="sr-only">Shirt number </span>
                      {p.shirtNumber}
                    </span>
                  )}
                </IntentLink>
              </li>
            );
          })}
        </ul>
      )}
      <Pager label="Player pages" page={page} pages={pages} href={(p) => listHref("/players", { q, team: teamKey, page: p })} />
    </div>
  );
}
