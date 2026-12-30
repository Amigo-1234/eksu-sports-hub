import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { CaptionButton } from "@/components/admin/CaptionStudio";
import { Disclosure } from "@/components/admin/Disclosure";
import { PlayerPhoto } from "@/components/admin/PlayerPhoto";
import { EligibilityBadge, ScreeningActions, ScreeningBadge } from "@/components/admin/Screening";
import { Badge, btn, Card, Empty, Field, inputCls, PageTitle, selectCls } from "@/components/admin/ui";
import { openScreening, setPlayerJerseyName, setPlayerPublicProfile, updatePlayer } from "@/lib/admin/actions/players";
import { getPlayerLinks } from "@/lib/data";
import { getPlayerPhoto } from "@/lib/admin/data/photos";
import { dateKey } from "@/lib/format";
import { listCompetitionOptions } from "@/lib/admin/data/competitions";
import { getPlayerDetail, getPlayerJerseyName } from "@/lib/admin/data/players";
import { listFaculties, listSeasons } from "@/lib/admin/data/reference";
import { listTeamRefs } from "@/lib/admin/data/teams";
import { formatWatDateTime, serverNow } from "@/lib/admin/time";
import { Notice } from "@/components/admin/ListTools";
import { Sections } from "@/components/admin/Sections";

export const metadata: Metadata = { title: "Player" };

const TRANSITION: Record<string, string> = {
  PENDING: "Pending",
  CLEARED: "Cleared",
  REJECTED: "Rejected",
  SUSPENDED: "Suspended",
};

export default async function PlayerPage({ params, searchParams }: PageProps<"/admin/players/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sp = await searchParams;
  const registered = sp.registered === "1";
  const notice = typeof sp.notice === "string" ? sp.notice.slice(0, 200) : "";
  const [detail, teams, seasons, faculties, competitions, jerseyName, saved] = await Promise.all([
    getPlayerDetail(id),
    listTeamRefs(),
    listSeasons(),
    listFaculties(),
    listCompetitionOptions(),
    getPlayerJerseyName(id),
    getPlayerPhoto(id),
  ]);
  if (!detail) notFound();
  const publicProfile = (await getPlayerLinks()).byId.get(id) ?? null;
  const { player, screenings, squads, lineups } = detail;
  const name = player.name ?? "Unnamed player";
  const activeSquad = squads.find((s) => s.active);
  const cleared = screenings.some((s) => s.status === "CLEARED" && !s.competition);
  const stages: [string, boolean, string][] = [
    ["Registered player", true, formatWatDateTime(player.created_at)],
    ["Screened player", cleared, cleared ? "Cleared" : screenings.length ? "Not cleared" : "No screening"],
    ["Squad player", !!activeSquad, activeSquad ? `${activeSquad.team.short_name} #${activeSquad.shirt_number}` : "Not in a squad"],
    ["Match line-up player", lineups.length > 0, lineups.length ? `${lineups.length} line-up${lineups.length > 1 ? "s" : ""}` : "Not selected yet"],
  ];

  const names = (
          <Card title="Names" id="names" description="Full name is the player name (profile heading, squad lists, search). The jersey name is what is printed on the shirt: it shows on the line-up pitch and on the profile's shirt.">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-ink-muted">Full name</dt>
                <dd className="font-semibold">{player.name ?? "Not recorded"}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Jersey name</dt>
                <dd className="font-semibold uppercase">{jerseyName ?? "Not set"}</dd>
              </div>
            </dl>
            <ActionForm action={setPlayerJerseyName}>
              <input type="hidden" name="player_id" value={id} />
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <Field label="Jersey name (max 20)" scope={`${id}-jersey`}>
                  <input name="jersey_name" maxLength={20} defaultValue={jerseyName ?? ""} placeholder="e.g. GOODNEWS" className={inputCls} />
                </Field>
                <Submit className={btn.secondary}>Save jersey name</Submit>
              </div>
              <p className="mt-1.5 text-xs text-ink-muted">Leave empty and save to clear it. Change the full name under Private details → Edit details.</p>
            </ActionForm>
          </Card>
  );
  const publicCard = (
          <Card title="Public profile" id="public-profile" description="Searchable profile page: name, team, position, shirt number and recorded match stats. Never matric numbers, phone numbers or screening details.">
            {publicProfile ? (
              <p className="text-sm">
                Visible at{" "}
                <Link href={publicProfile.path} className="font-semibold text-brand-fg underline" target="_blank">
                  {publicProfile.path}
                </Link>
              </p>
            ) : (
              <p className="text-sm text-ink-muted">
                Not public. Profiles show only for cleared players in an active squad of the current season (never placeholders), unless hidden here.
              </p>
            )}
            {publicProfile && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href={`/admin/news/new?player=${id}`} className={btn.primary}>Prepare spotlight</Link>
                <CaptionButton source={{ type: "player", id }} />
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <ActionForm action={setPlayerPublicProfile}>
                <input type="hidden" name="player_id" value={id} />
                <input type="hidden" name="public" value="0" />
                <Submit className={btn.secondary}>Hide public profile</Submit>
              </ActionForm>
              <ActionForm action={setPlayerPublicProfile}>
                <input type="hidden" name="player_id" value={id} />
                <input type="hidden" name="public" value="1" />
                <Submit className={btn.secondary}>Allow public profile</Submit>
              </ActionForm>
            </div>
          </Card>
  );
  const photo = (
          <Card title="Photo for graphics" id="photo" description="Private. Used only in pictures an admin makes, and only with permission. Registration photos are never used.">
            {saved.ready ? <PlayerPhoto playerId={id} name={name} photo={saved.photo} today={dateKey(serverNow())} /> : <p className="text-sm text-ink-muted">A database update is needed first: run 20261230230000_player_photos_quiet_results.sql in Supabase.</p>}
          </Card>
  );
  const screening = (
          <Card title="Screening" id="screening" description="One decision per team and season (optionally one competition). History is never overwritten.">
            {screenings.length === 0 ? (
              <Empty title="No screening yet" />
            ) : (
              <ul className="space-y-4">
                {screenings.map((s) => {
                  const scope = `${s.team.short_name} · ${s.season.name}${s.competition ? ` · ${s.competition.name}` : ""}`;
                  return (
                    <li key={s.id} id={`screening-${s.id}`} className="rounded-lg border border-line p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="flex flex-wrap items-center gap-2 font-bold">
                          <ScreeningBadge status={s.status} />
                          {scope}
                        </p>
                        {s.competition && <Badge tone="muted">Competition restriction</Badge>}
                      </div>
                      <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
                        <div>
                          <dt className="text-xs text-ink-muted">Decided</dt>
                          <dd>{s.decided_at ? `${formatWatDateTime(s.decided_at)}${s.decided_by ? ` by ${s.decided_by}` : ""}` : "Not yet"}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-ink-muted">Screening date</dt>
                          <dd>{s.screened_on ?? "—"}</dd>
                        </div>
                        {s.reason && (
                          <div className="sm:col-span-2">
                            <dt className="text-xs text-ink-muted">Reason</dt>
                            <dd className="break-words">{s.reason}</dd>
                          </div>
                        )}
                        {s.notes && (
                          <div className="sm:col-span-2">
                            <dt className="text-xs text-ink-muted">Notes</dt>
                            <dd className="break-words">{s.notes}</dd>
                          </div>
                        )}
                      </dl>
                      <div className="mt-3">
                        <ScreeningActions id={s.id} status={s.status} player={name} scope={scope} returnTo={`/admin/players/${player.id}`} />
                      </div>
                      <details className="mt-3 text-sm">
                        <summary className="cursor-pointer font-semibold text-brand-700">Decision history ({s.history.length})</summary>
                        <ol className="mt-2 space-y-2 border-l-2 border-line pl-3">
                          {s.history.map((h, i) => (
                            <li key={i}>
                              <p className="font-semibold">
                                {h.from ? `${TRANSITION[h.from]} → ${TRANSITION[h.to]}` : `Opened as ${TRANSITION[h.to].toLowerCase()}`}
                              </p>
                              <p className="text-xs text-ink-muted">
                                {formatWatDateTime(h.at)} · {h.by ?? "system"}
                                {h.screened_on ? ` · screened ${h.screened_on}` : ""}
                              </p>
                              {h.reason && <p className="text-xs break-words">Reason: {h.reason}</p>}
                              {h.notes && <p className="text-xs break-words text-ink-muted">Notes: {h.notes}</p>}
                            </li>
                          ))}
                        </ol>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
            <Disclosure summary="Open another screening (new season, new team, or a competition restriction)" className="mt-4">
              <ActionForm action={openScreening}>
                <input type="hidden" name="player_id" value={player.id} />
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Team">
                    <select name="team_id" required defaultValue="" className={selectCls}>
                      <option value="" disabled>
                        Choose
                      </option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Season">
                    <select name="season_id" required defaultValue={seasons.find((s) => s.is_current)?.id ?? ""} className={selectCls}>
                      {seasons.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Competition (optional)">
                    <select name="competition_id" defaultValue="" className={selectCls}>
                      <option value="">Whole season</option>
                      {competitions.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} · {c.season}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <p className="mt-2 text-xs text-ink-muted">
                  A competition screening can only add a restriction: the player also needs a CLEARED season screening for that team.
                </p>
                <Submit className={`${btn.primary} mt-3`}>Open screening</Submit>
              </ActionForm>
            </Disclosure>
          </Card>
  );
  const squadCard = (
          <Card title="Squad membership" description="Memberships are deactivated, never deleted, so history stays reproducible.">
            {squads.length === 0 ? (
              <Empty title="Not in any squad">
                Once cleared, add the player from the{" "}
                <Link href="/admin/squads" className="font-semibold text-brand-fg underline">
                  squad page
                </Link>
                .
              </Empty>
            ) : (
              <ul className="divide-y divide-line">
                {squads.map((q) => (
                  <li key={q.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    <span className="w-10 font-display text-xl font-bold tabular-nums">{q.shirt_number}</span>
                    <Link href={`/admin/squads?team=${q.team.id}&season=${q.season.id}`} className="min-w-0 flex-1 font-semibold text-brand-fg hover:underline">
                      {q.team.name} · {q.season.name}
                    </Link>
                    {q.position && <Badge tone="muted">{q.position}</Badge>}
                    {q.captain && <Badge tone="warn">Captain</Badge>}
                    {q.active ? <EligibilityBadge status={q.eligibility} /> : <Badge tone="muted">Left {q.left_at ? formatWatDateTime(q.left_at) : ""}</Badge>}
                    {!q.active && q.left_reason && <span className="w-full pl-12 text-xs text-ink-muted">Reason: {q.left_reason}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
  );
  const lineupCard = (
          <Card title="Match line-ups">
            {lineups.length === 0 ? (
              <Empty title="Not selected for a match yet" />
            ) : (
              <ul className="divide-y divide-line">
                {lineups.map((l) => (
                  <li key={l.match_id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    <Link href={`/admin/matches/${l.match_id}`} className="min-w-0 flex-1 font-semibold text-brand-fg hover:underline">
                      {l.team} v {l.opponent} · {formatWatDateTime(l.scheduled_at)}
                    </Link>
                    <Badge tone="muted">
                      {l.role === "STARTER" ? "Starter" : "Sub"} #{l.shirt_number}
                    </Badge>
                    {l.captain && <Badge tone="warn">Captain</Badge>}
                    <Badge tone={l.lineup_status === "CONFIRMED" ? "ok" : "neutral"}>{l.lineup_status === "CONFIRMED" ? "Confirmed" : "Draft"}</Badge>
                    {l.match_status === "SCHEDULED" && l.eligibility !== "CLEARED" && <EligibilityBadge status={l.eligibility} />}
                  </li>
                ))}
              </ul>
            )}
          </Card>
  );
  const privateCard = (
          <Card title="Private details" description="Visible to administrators only. Never shown publicly or to operators.">
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-xs text-ink-muted">Student / matric number</dt>
                <dd className="font-mono font-bold break-all">{player.student_id ?? "Not recorded"}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Registered</dt>
                <dd>
                  {formatWatDateTime(player.created_at)}
                  {player.registered_by ? ` by ${player.registered_by}` : ""}
                </dd>
              </div>
            </dl>
            <Disclosure summary="Edit details" className="mt-3">
              <ActionForm action={updatePlayer}>
                <input type="hidden" name="player_id" value={player.id} />
                <div className="space-y-3">
                  <Field label="Player name" scope={player.id}>
                    <input name="display_name" required maxLength={80} defaultValue={player.name ?? ""} className={inputCls} />
                  </Field>
                  <Field label="Student / matric number" scope={player.id}>
                    <input name="student_id" required maxLength={40} defaultValue={player.student_id ?? ""} className={inputCls} autoComplete="off" />
                  </Field>
                  <Field label="Department" scope={player.id}>
                    <select name="department_id" defaultValue={player.department_id ?? ""} className={selectCls}>
                      <option value="">Not recorded</option>
                      {faculties.map((f) => (
                        <optgroup key={f.id} label={f.name}>
                          {f.departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </Field>
                  <Field label="Faculty" scope={player.id}>
                    <select name="faculty_id" defaultValue={player.faculty_id ?? ""} className={selectCls}>
                      <option value="">From department / not recorded</option>
                      {faculties.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Submit className={`${btn.primary} mt-3`}>Save details</Submit>
              </ActionForm>
            </Disclosure>
          </Card>
  );
  const eligibility = (
          <Card title="Match eligibility">
            <p className="text-sm text-ink-muted">A player can be picked for a match only when all of these hold:</p>
            <ul className="mt-2 space-y-1 text-sm">
              <li>{cleared ? "✓" : "✗"} Season screening CLEARED for the team</li>
              <li>{activeSquad ? "✓" : "✗"} Active member of that team&apos;s season squad</li>
              <li>• No pending/rejected/suspended screening for the match&apos;s competition</li>
            </ul>
          </Card>
  );

  const squadHref = activeSquad ? `/admin/squads?team=${activeSquad.team.id}&season=${activeSquad.season.id}` : screenings[0] ? `/admin/squads?team=${screenings[0].team.id}&season=${screenings[0].season.id}` : "/admin/squads";
  return (
    <>
      <PageTitle
        title={name}
        back={{ href: "/admin/players", label: "Players" }}
        description={
          [activeSquad ? `${activeSquad.team.name}, No. ${activeSquad.shirt_number}` : "Not in a squad", player.faculty, player.department].filter(Boolean).join(" · ")
        }
        actions={
          <>
            <Link href={squadHref} className={registered || !activeSquad ? btn.primary : btn.secondary}>
              {activeSquad ? "Open squad" : "Add to a squad"}
            </Link>
            {publicProfile && (
              <Link href={publicProfile.path} target="_blank" className={btn.secondary}>
                Public profile ↗
              </Link>
            )}
          </>
        }
      />
      {notice && <Notice>{notice}</Notice>}
      {registered && (
        <Notice
          action={
            <>
              <Link href={squadHref} className={btn.small}>
                Give a shirt number
              </Link>
              <Link href={`/admin/players/new${screenings[0] ? `?team=${screenings[0].team.id}&season=${screenings[0].season.id}` : ""}`} className={btn.small}>
                Add another player
              </Link>
            </>
          }
        >
          Player saved. Next: add them to the squad.
        </Notice>
      )}
      <Sections
        label="Player sections"
        initial="overview"
        sections={[
          {
            id: "overview",
            label: "Overview",
            content: (
              <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <div className="min-w-0 space-y-4">
                  {squadCard}
                  {lineupCard}
                </div>
                <div className="min-w-0 space-y-4">
                  <Card title="Progress">
                    <ol className="space-y-2" aria-label="Player status">
                      {stages.map(([label, done, detailText]) => (
                        <li key={label} className="flex items-baseline gap-2.5 text-sm">
                          <span aria-hidden="true" className={done ? "font-bold text-win" : "text-ink-faint"}>
                            {done ? "✓" : "○"}
                          </span>
                          <span className="min-w-0 flex-1 font-medium">
                            {label}
                            <span className="sr-only">{done ? " (done)" : " (not yet)"}</span>
                          </span>
                          <span className="text-right text-[13px] text-ink-muted">{detailText}</span>
                        </li>
                      ))}
                    </ol>
                  </Card>
                  {eligibility}
                </div>
              </div>
            ),
          },
          { id: "details-tab", label: "Private details", content: <div className="max-w-3xl">{privateCard}</div> },
          {
            id: "profile-tab",
            label: "Names & public profile",
            content: (
              <div className="grid items-start gap-4 xl:grid-cols-2">
                {names}
                {publicCard}
              </div>
            ),
          },
          { id: "photo-tab", label: "Photo & consent", note: saved.photo ? undefined : "None", content: <div className="max-w-3xl">{photo}</div> },
          { id: "screening-tab", label: "Screening history", note: String(screenings.length), content: screening },
        ]}
      />
    </>
  );
}
