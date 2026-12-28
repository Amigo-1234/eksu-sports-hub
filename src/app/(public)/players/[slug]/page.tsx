import type { Metadata } from "next";
import { MediaSection } from "@/components/media/MediaSection";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { JsonLd } from "@/components/seo/JsonLd";
import { FavouriteStar } from "@/components/favourites/FavouriteStar";
import { TeamCrest } from "@/components/team/TeamCrest";
import { JerseyShirt } from "@/components/player/JerseyShirt";
import { BackLink } from "@/components/ui/BackLink";
import { getCompetitions, getJerseyNames, getPlayerDirectory, getPlayerProfile, getTeams, type PlayerProfileData } from "@/lib/data";
import { crestOf } from "@/lib/crests";
import { formatShortDate } from "@/lib/format";
import { matchHref } from "@/lib/match";
import { findByIdKey, idKeyFromSlug, POSITION_NAMES } from "@/lib/players";
import { absoluteUrl, breadcrumbLd, SITE_NAME, SITE_URL, teamPath } from "@/lib/seo";
import type { Team } from "@/lib/types";

/*
 * Public player profile: /players/<name>-<id>. Shown only for players the
 * site already lists publicly (see public_player_index); everything on the
 * page comes from the squad record and recorded match events.
 */

/*
 * The same for everyone: the finished page is kept and served straight away,
 * rebuilt in the background at most every 5 minutes, and at once after an
 * admin change (public data tag). Built on first request, not at deploy.
 */
export const dynamic = "force-static";
export const revalidate = 300;
export function generateStaticParams() {
  return [];
}

async function load(slug: string) {
  const key = idKeyFromSlug(slug);
  if (!key) return null;
  const dir = await getPlayerDirectory();
  const entry = findByIdKey(dir, key);
  if (!entry) return null;
  const [profile, teams, competitions] = await Promise.all([getPlayerProfile(entry.player.id), getTeams(), getCompetitions()]);
  if (!profile) return null;
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const compById = new Map(competitions.map((c) => [c.id, c]));
  return { entry, profile, teamById, compById };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function summaryLine(p: PlayerProfileData, team: Team | undefined): string {
  const t = p.totals;
  const role = p.teams[0]?.position ? POSITION_NAMES[p.teams[0].position] ?? null : null;
  const who = `${p.name} is ${role ? `a ${role.toLowerCase()}` : "a player"}${team ? ` for ${team.name}` : ""} in EKSU football`;
  if (t.appearances === 0) return `${who}. No match appearances have been recorded on EKSU Sports Hub yet.`;
  const bits = [plural(t.appearances, "recorded appearance"), plural(t.goals, "goal")];
  if (t.assists) bits.push(plural(t.assists, "assist"));
  const list = bits.length > 1 ? `${bits.slice(0, -1).join(", ")} and ${bits[bits.length - 1]}` : bits[0];
  return `${who}, with ${list} on EKSU Sports Hub.`;
}

export async function generateMetadata({ params }: PageProps<"/players/[slug]">): Promise<Metadata> {
  const data = await load((await params).slug);
  if (!data) return { title: "Player not found", robots: { index: false } };
  const { entry, profile, teamById } = data;
  const team = teamById.get(profile.teams[0]?.teamId ?? entry.player.teamId);
  const title = `${profile.name} — ${team ? `${team.name} ` : ""}Player`;
  const description = `${summaryLine(profile, team)} Squad number, position, goals, assists, cards and matches.`;
  const crest = team ? crestOf(team) : undefined;
  return {
    title: { absolute: `${title} | ${SITE_NAME}` },
    description,
    alternates: { canonical: entry.path },
    openGraph: { type: "profile", title, description, url: entry.path, siteName: SITE_NAME, ...(crest ? { images: [{ url: crest, alt: `${team!.name} crest` }] } : {}) },
    twitter: { card: "summary", title, description },
  };
}

export default async function PlayerPage({ params }: PageProps<"/players/[slug]">) {
  const slug = (await params).slug;
  const data = await load(slug);
  if (!data) notFound();
  const { entry, profile, teamById, compById } = data;
  // One address per player: renamed or shortened links move to the current one.
  if (`/players/${decodeURIComponent(slug)}` !== entry.path) permanentRedirect(entry.path);

  const places = profile.teams.map((t) => ({ ...t, team: teamById.get(t.teamId) })).filter((t) => t.team);
  const main = places[0];
  const jersey = (await getJerseyNames(profile.teams.map((x) => x.teamId))).byPlayer[profile.id] ?? null;
  const t = profile.totals;
  const url = absoluteUrl(entry.path);
  const competitionsPlayed = profile.byCompetition.map((c) => ({ ...c, comp: compById.get(c.competitionId) })).filter((c) => c.comp);
  const recent = profile.matches.slice(0, 10);

  const stats: [string, number][] = [
    ["Appearances", t.appearances],
    ["Goals", t.goals],
    ["Assists", t.assists],
    ["Yellow cards", t.yellowCards],
    ["Red cards", t.redCards],
  ];

  return (
    <div className="pt-2 sm:pt-4">
      <JsonLd
        data={[
          {
            "@type": "ProfilePage",
            "@id": `${url}#page`,
            url,
            name: `${profile.name} — player profile`,
            isPartOf: { "@id": `${SITE_URL}/#website` },
            mainEntity: {
              "@type": "Person",
              "@id": `${url}#person`,
              name: profile.name,
              url,
              jobTitle: "Footballer",
              description: summaryLine(profile, main?.team),
              ...(places.length
                ? {
                    memberOf: places.map((p) => ({
                      "@type": "SportsTeam",
                      // Same identifier as the club page's own SportsTeam, so search engines join the two.
                      "@id": `${absoluteUrl(teamPath(p.team!))}#team`,
                      name: p.team!.name,
                      url: absoluteUrl(teamPath(p.team!)),
                      sport: "Football",
                    })),
                  }
                : {}),
              affiliation: { "@type": "CollegeOrUniversity", name: "Ekiti State University", alternateName: "EKSU" },
              ...(jersey && jersey.toLowerCase() !== profile.name.toLowerCase() ? { alternateName: jersey } : {}),
            },
          },
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Players", path: "/players" },
            ...(main ? [{ name: main.team!.name, path: teamPath(main.team!) }] : []),
            { name: profile.name, path: entry.path },
          ]),
        ]}
      />
      <div className="flex items-start justify-between">
        <BackLink fallbackHref={main ? teamPath(main.team!) : "/players"} />
        <FavouriteStar kind="player" id={profile.id} name={profile.name} size={24} className="size-11" />
      </div>

      <section className="relative overflow-hidden rounded-card border border-line bg-surface p-4">
        {main && <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: main.team!.colors.primary }} aria-hidden="true" />}
        <div className="flex items-center gap-4">
          {main && <TeamCrest team={main.team!} size="xl" />}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold tracking-wide text-ink-muted uppercase">EKSU football player</p>
            <h1 className="font-display text-[26px] leading-none font-extrabold tracking-[0.01em] uppercase sm:text-[32px]">{profile.name}</h1>
            {jersey && (
              <p className="mt-1 text-sm font-semibold">
                Jersey name: <span className="font-display font-bold tracking-wide uppercase">{jersey}</span>
              </p>
            )}
            <p className="mt-1 text-sm text-ink-muted">{summaryLine(profile, main?.team)}</p>
          </div>
          {main && (jersey || main.shirtNumber != null) && (
            <JerseyShirt name={jersey} number={main.shirtNumber} primary={main.team!.colors.primary} secondary={main.team!.colors.secondary} className="hidden size-24 shrink-0 min-[420px]:block sm:size-28" />
          )}
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
          {places.map((p) => (
            <div key={p.teamId} className="contents">
              <div>
                <dt className="text-[11px] font-bold text-ink-faint uppercase">Team</dt>
                <dd className="font-semibold">
                  <Link href={teamPath(p.team!)} className="text-brand-fg hover:underline">{p.team!.name}</Link>
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-bold text-ink-faint uppercase">Position</dt>
                <dd className="font-semibold">{p.position ? POSITION_NAMES[p.position] ?? p.position : "Not recorded"}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-bold text-ink-faint uppercase">Shirt number</dt>
                <dd className="font-semibold tabular-nums">{p.shirtNumber ?? "Not recorded"}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-bold text-ink-faint uppercase">Role</dt>
                <dd className="font-semibold">{p.captain ? "Captain" : "Squad player"}</dd>
              </div>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="stats-h" className="mt-4">
        <h2 id="stats-h" className="mb-2 px-1 font-display text-lg font-extrabold uppercase">Recorded statistics</h2>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {stats.map(([label, value]) => (
            <li key={label} className="rounded-card border border-line bg-surface px-3 py-2 text-center">
              <span className="block font-display text-2xl font-extrabold tabular-nums">{value}</span>
              <span className="text-[11px] font-bold text-ink-muted uppercase">{label}</span>
            </li>
          ))}
        </ul>
        {t.appearances > 0 && (
          <p className="mt-2 px-1 text-xs text-ink-faint">
            {plural(t.starts, "start")}, {plural(t.subAppearances, "appearance")} off the bench
            {t.penaltyGoals ? `, ${plural(t.penaltyGoals, "penalty goal")}` : ""}. Counted from matches recorded on EKSU Sports Hub; earlier or unrecorded
            matches are not included.
          </p>
        )}
      </section>

      {competitionsPlayed.length > 0 && (
        <section aria-labelledby="comps-h" className="mt-5">
          <h2 id="comps-h" className="mb-2 px-1 font-display text-lg font-extrabold uppercase">Competitions</h2>
          <div className="overflow-hidden rounded-card border border-line bg-surface">
            <table className="w-full text-sm">
              <caption className="sr-only">{profile.name} by competition</caption>
              <thead>
                <tr className="border-b border-line text-left text-[11px] font-bold text-ink-faint uppercase">
                  <th scope="col" className="px-3 py-2">Competition</th>
                  <th scope="col" className="px-2 py-2 text-right">Apps</th>
                  <th scope="col" className="px-2 py-2 text-right">Goals</th>
                  <th scope="col" className="px-2 py-2 text-right">Assists</th>
                  <th scope="col" className="px-3 py-2 text-right">Cards</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {competitionsPlayed.map((c) => (
                  <tr key={c.competitionId}>
                    <td className="px-3 py-2">
                      <Link href={`/competitions/${c.competitionId}`} className="font-semibold text-brand-fg hover:underline">{c.comp!.name}</Link>
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">{c.appearances}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{c.goals}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{c.assists}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{c.yellowCards + c.redCards}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="mt-5">
        <MediaSection filter={{ playerId: profile.id }} id="player-media" />
      </div>

      <section aria-labelledby="matches-h" className="mt-5">
        <h2 id="matches-h" className="mb-2 px-1 font-display text-lg font-extrabold uppercase">Recent matches</h2>
        {recent.length === 0 ? (
          <p className="rounded-card border border-line bg-surface px-4 py-3 text-sm text-ink-muted">
            No match appearances recorded yet. Matches will appear here once {profile.name} features in a recorded game.
          </p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {recent.map((m) => {
              const home = teamById.get(m.homeTeamId);
              const away = teamById.get(m.awayTeamId);
              const contrib = [
                m.goals ? plural(m.goals, "goal") : null,
                m.assists ? plural(m.assists, "assist") : null,
                m.yellowCards ? "yellow card" : null,
                m.redCards ? "red card" : null,
                m.started ? "started" : m.cameOn ? "came on" : null,
              ].filter(Boolean);
              return (
                <li key={m.matchId}>
                  <Link href={matchHref(m.matchId)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-subtle/60">
                    <span className="w-16 shrink-0 text-xs text-ink-muted tabular-nums">{formatShortDate(m.kickoffAt)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {home?.name ?? "Home"} {m.homeScore ?? "–"}–{m.awayScore ?? "–"} {away?.name ?? "Away"}
                      </span>
                      <span className="block truncate text-xs text-ink-muted">
                        {compById.get(m.competitionId)?.name ?? ""}
                        {contrib.length ? ` · ${contrib.join(", ")}` : ""}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="mt-5 px-1 text-xs text-ink-faint">
        Profile built from the team&apos;s registered squad and matches recorded on EKSU Sports Hub. Players or teams can ask the organisers to correct or hide a profile.
      </p>
    </div>
  );
}
