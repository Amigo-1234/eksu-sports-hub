import type { Metadata } from "next";
import Link from "next/link";
import { TeamCrest } from "@/components/team/TeamCrest";
import { EmptyState } from "@/components/ui/EmptyState";
import { getPlayerDirectory, getTeams } from "@/lib/data";
import { SITE_NAME, teamPath } from "@/lib/seo";

export const metadata: Metadata = {
  title: { absolute: `EKSU Football Players — Squads & Player Profiles | ${SITE_NAME}` },
  description:
    "Find EKSU football players by team: profiles with squad numbers, positions, appearances, goals, assists and cards from matches recorded on EKSU Sports Hub.",
  alternates: { canonical: "/players" },
};

/** Every public player profile, grouped by team (crawlable links to each profile). */
export default async function PlayersPage() {
  const [dir, teams] = await Promise.all([getPlayerDirectory(), getTeams()]);
  const groups = teams
    .map((team) => ({
      team,
      players: [...dir.byId.values()]
        .flatMap((e) => e.teams.filter((t) => t.teamId === team.id).map((t) => ({ ...t, path: e.path })))
        .sort((a, b) => (a.shirtNumber ?? 999) - (b.shirtNumber ?? 999) || a.name.localeCompare(b.name)),
    }))
    .filter((g) => g.players.length > 0)
    .sort((a, b) => a.team.name.localeCompare(b.team.name));

  return (
    <div className="pt-2 sm:pt-4">
      <h1 className="px-1 font-display text-[26px] leading-none font-extrabold uppercase sm:text-[32px]">EKSU football players</h1>
      <p className="mt-1 px-1 text-sm text-ink-muted">
        {dir.byId.size} player profiles across {groups.length} teams. Each profile shows the player&apos;s team, position, shirt number and the
        appearances, goals, assists and cards recorded on EKSU Sports Hub.
      </p>
      {groups.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="No player profiles yet" description="Player profiles appear here once squads are registered." />
        </div>
      ) : (
        <>
          <nav aria-label="Teams" className="mt-4 flex flex-wrap gap-1.5 px-1">
            {groups.map((g) => (
              <a key={g.team.id} href={`#t-${g.team.id}`} className="rounded-full bg-subtle px-2.5 py-1 text-xs font-semibold text-ink-muted hover:text-brand-fg">
                {g.team.shortName}
              </a>
            ))}
          </nav>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {groups.map((g) => (
              <section key={g.team.id} id={`t-${g.team.id}`} aria-labelledby={`h-${g.team.id}`} className="overflow-hidden rounded-card border border-line bg-surface [contain-intrinsic-size:auto_480px] [content-visibility:auto]">
                <h2 id={`h-${g.team.id}`} className="flex items-center gap-2 border-b border-line bg-subtle/70 px-3 py-2">
                  <TeamCrest team={g.team} size="sm" />
                  <Link href={teamPath(g.team)} className="truncate text-sm font-bold hover:text-brand-fg">{g.team.name}</Link>
                </h2>
                <ul className="divide-y divide-line">
                  {g.players.map((p) => (
                    <li key={p.path}>
                      <Link href={p.path} className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-subtle/60">
                        <span className="w-7 shrink-0 text-right font-display font-bold text-ink-muted tabular-nums">{p.shirtNumber ?? ""}</span>
                        <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                        {p.position && <span className="text-xs text-ink-faint">{p.position}</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
