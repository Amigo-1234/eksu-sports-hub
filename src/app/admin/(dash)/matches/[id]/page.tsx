import { GoArrow } from "@/components/ui/GoArrow";
import { createMatchDraft } from "@/lib/admin/actions/news";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { AddEventForm } from "@/components/admin/AddEventForm";
import { AssignForm } from "@/components/admin/AssignForm";
import { CaptionButton } from "@/components/admin/CaptionStudio";
import { ConfirmAction } from "@/components/admin/ConfirmAction";
import { FixtureFields } from "@/components/admin/FixtureFields";
import { Menu } from "@/components/admin/Menu";
import { Notice } from "@/components/admin/ListTools";
import { Sections, type Section } from "@/components/admin/Sections";
import { JsonDiff } from "@/components/admin/JsonDiff";
import { LiveClock } from "@/components/admin/LiveClock";
import { clockLabel } from "@/lib/admin/clock";
import { eventLabel } from "@/components/admin/LiveMatchCard";
import { Badge, btn, Card, Empty, Field, inputCls, PageTitle, StatusBadge } from "@/components/admin/ui";
import { clearAssignments, recordResult, rescheduleMatch, setMatchOutcome, setOfficials, updateFixture, voidEvent } from "@/lib/admin/actions/matches";
import { setLineupOverride } from "@/lib/admin/actions/lineups";
import { recomputeStandings } from "@/lib/admin/actions/competitions";
import { listCompetitionOptions } from "@/lib/admin/data/competitions";
import { getMatchAudience, getMatchRow, inspectMatch, listEventTypes, type TeamLineupSummary } from "@/lib/admin/data/matches";
import { getRecordMatch } from "@/lib/admin/data/records";
import { completion, recordIssues } from "@/lib/admin/record-issues";
import { RecordCompletion, RecordIssueList } from "@/components/admin/RecordIssueList";
import { AudiencePanel } from "@/components/admin/AudiencePanel";
import { listVenues } from "@/lib/admin/data/reference";
import { getFeaturedSetting } from "@/lib/admin/data/site";
import { setFeaturedMatch } from "@/lib/admin/actions/site";
import { FEATURED_KICKER_MAX } from "@/lib/featured-match";
import { listAssignableOperators } from "@/lib/admin/data/staff";
import { listTeamRefs, squadsForMatch } from "@/lib/admin/data/teams";
import { EventAssistForm, EventPlayerForm, ReplacePlaceholderForm } from "@/components/admin/EventPlayerForms";
import { formatWatDateTime, serverNow, toWatInput } from "@/lib/admin/time";

export const metadata: Metadata = { title: "Match" };

const LIVE = new Set(["1H", "HT", "2H"]);

/** Events whose player can be named or changed later (no re-recording). */
const ATTRIBUTABLE = new Set(["GOAL", "PENALTY_GOAL", "OWN_GOAL", "PENALTY_MISS", "PENALTY_SAVED", "PENALTY_AWARDED", "INJURY"]);

export default async function MatchPage({ params, searchParams }: PageProps<"/admin/matches/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const created = (await searchParams).created === "1";
  const row = await getMatchRow(id);
  if (!row) notFound();
  const [record, detail, operators, eventTypes, squads, competitions, teams, venues, audience, featuredState] = await Promise.all([
    // Best effort: these checks must never take the match page down.
    getRecordMatch(id).catch(() => null),
    inspectMatch(id),
    listAssignableOperators(),
    listEventTypes(),
    squadsForMatch(id),
    listCompetitionOptions(),
    listTeamRefs(),
    listVenues(),
    getMatchAudience(id),
    getFeaturedSetting(),
  ]);
  const now = serverNow();
  const m = detail.state.match;
  const status = m.status;
  const primary = detail.assignments.find((a) => a.active && a.role === "PRIMARY");
  const backup = detail.assignments.find((a) => a.active && a.role === "BACKUP");
  const canAssign = !["FT", "CANCELLED", "ABANDONED"].includes(status);
  const canCorrect = ["1H", "HT", "2H", "FT", "ABANDONED"].includes(status);
  const teamName = (tid: string) => (tid === m.home_team_id ? row.home.short_name : row.away.short_name);
  const events = [...detail.state.events].sort((a, b) => b.seq - a.seq);
  const startsIn = Date.parse(row.scheduled_at) - now;

  const NOT_PLAYED = new Set<string>(["SCHEDULED", "POSTPONED", "CANCELLED"]);

  const state = (
          <Card title="Match state" description="The score is counted from the recorded events. To change it, correct the events.">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <StatusBadge status={status} />
              {LIVE.has(status) && (
                <span className="text-sm font-bold text-live">
                  <LiveClock match={m} serverNow={Date.parse(detail.state.server_time) || now} initial={clockLabel(m, Date.parse(detail.state.server_time) || now)} />
                </span>
              )}
            </div>
            <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <span className="text-right font-display text-xl font-bold break-words">{row.home.name}</span>
              {NOT_PLAYED.has(status) ? (
                <span className="px-3 text-lg font-semibold text-ink-muted">v</span>
              ) : (
                <span className="rounded-lg bg-ink px-3 py-1.5 font-display text-4xl leading-none font-bold text-white tabular-nums" aria-label={`Score ${m.home_score} to ${m.away_score}`}>
                  {m.home_score}–{m.away_score}
                </span>
              )}
              <span className="font-display text-xl font-bold break-words">{row.away.name}</span>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs text-ink-muted">Period</dt>
                <dd className="font-semibold">{m.current_period ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Clock</dt>
                <dd className="font-semibold">{m.clock_running ? (m.paused_at ? "Paused" : "Running") : "Stopped"}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Stoppage announced</dt>
                <dd className="font-semibold">{Math.round(m.stoppage_seconds / 60)} min</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">In control</dt>
                <dd className="font-semibold">{detail.match.active_operator_name ?? "Nobody"}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Kicked off</dt>
                <dd className="font-semibold">{formatWatDateTime(detail.match.started_at)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Finished</dt>
                <dd className="font-semibold">{formatWatDateTime(detail.match.finished_at)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Updates recorded</dt>
                <dd className="font-semibold tabular-nums">{m.seq}</dd>
              </div>
              {detail.match.status_note && (
                <div className="col-span-2">
                  <dt className="text-xs text-ink-muted">Status note</dt>
                  <dd className="font-semibold break-words">{detail.match.status_note}</dd>
                </div>
              )}
            </dl>
            {detail.periods.length > 0 && (
              <>
                <h3 className="mt-4 mb-1 text-xs font-bold text-ink-muted">Period history</h3>
                <ul className="text-sm">
                  {detail.periods.map((p) => (
                    <li key={p.period}>
                      {p.period === 1 ? "1st half" : p.period === 2 ? "2nd half" : `Period ${p.period}`}: {formatWatDateTime(p.started_at)} → {p.ended_at ? formatWatDateTime(p.ended_at) : "in progress"}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
  );
  const result = status === "SCHEDULED" && detail.state.events.length === 0 && (
            <ResultEntry id={id} home={row.home.short_name} away={row.away.short_name} open={startsIn < 0} />
          );
  const lineups = (
          <Card
            title="Line-ups"
            id="lineups"
            description={
              status === "SCHEDULED"
                ? "Both line-ups must be confirmed before the operator can start the match. Confirmed line-ups are public."
                : "Line-ups are locked once the match has started. Corrections are audited."
            }
          >
            <div className="grid gap-3 sm:grid-cols-2">
              {(["home", "away"] as const).map((side) => (
                <LineupSummary
                  key={side}
                  side={side}
                  team={side === "home" ? row.home.short_name : row.away.short_name}
                  lineup={detail.lineups[side]}
                  href={`/admin/matches/${id}/lineup/${side}`}
                  scheduled={status === "SCHEDULED"}
                />
              ))}
            </div>
            {status === "SCHEDULED" && (
              <div className="mt-4 rounded-lg border border-line bg-canvas p-3 text-sm">
                <h3 className="font-bold">Emergency kick-off override</h3>
                {detail.match.lineup_override_reason ? (
                  <>
                    <p className="mt-1">
                      <Badge tone="warn">Override active</Badge> {detail.match.lineup_override_reason}
                    </p>
                    <p className="text-xs text-ink-muted">
                      Recorded {formatWatDateTime(detail.match.lineup_override_at)} by {detail.match.lineup_override_by_name ?? "an administrator"}. The
                      operator can start without confirmed line-ups.
                    </p>
                    <div className="mt-2">
                      <ConfirmAction
                        action={setLineupOverride}
                        hidden={{ match_id: id, clear: "1" }}
                        trigger="Remove override"
                        triggerClass={btn.small}
                        tone="primary"
                        title="Require confirmed line-ups again?"
                        confirmLabel="Remove override"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <p className="mt-1 text-ink-muted">
                      Only for emergencies (e.g. team sheets unavailable and the referee is ready). Operators cannot bypass line-up confirmation.
                    </p>
                    <div className="mt-2">
                      <ConfirmAction
                        action={setLineupOverride}
                        hidden={{ match_id: id }}
                        trigger="Allow start without line-ups"
                        triggerClass={btn.small}
                        title="Allow kick-off without confirmed line-ups?"
                        body="The operator will be able to start this match even though line-ups are missing or not confirmed. This is recorded in the audit log."
                        reason={{ label: "Reason (required)", required: true, placeholder: "e.g. Team sheets lost; referee approved kick-off" }}
                        typeToConfirm="OVERRIDE"
                        confirmLabel="Record override"
                      />
                    </div>
                  </>
                )}
              </div>
            )}
          </Card>
  );
  const officials = (
          <Card title="Match officials" id="officials" description="Shown on the public match page. Leave a field empty to remove it.">
            <ActionForm action={setOfficials} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="match_id" value={id} />
              {(
                [
                  ["REFEREE", "Referee"],
                  ["ASSISTANT_1", "Assistant referee 1"],
                  ["ASSISTANT_2", "Assistant referee 2"],
                  ["FOURTH", "Fourth official"],
                  ["COMMISSIONER", "Match commissioner"],
                ] as const
              ).map(([role, label]) => (
                <label key={role} className="block text-sm">
                  <span className="mb-1 block font-bold">{label}</span>
                  <input
                    name={`official_${role}`}
                    maxLength={60}
                    defaultValue={((m as { officials?: { role: string; name: string }[] }).officials ?? []).find((o) => o.role === role)?.name ?? ""}
                    className="h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-[16px]"
                  />
                </label>
              ))}
              <div className="sm:col-span-2">
                <Submit className={btn.primary}>Save officials</Submit>
              </div>
            </ActionForm>
          </Card>
  );
  const media = (status === "FT" || status === "SCHEDULED" || status === "HT") && (
            <Card title="News and social media" description="Start a story or a caption from this match's official record. A story is saved as a draft for you to check, add photos and publish.">
              <div className="mb-3 flex flex-wrap gap-2">
                <Link href={`/admin/matches/${id}/content#graphic`} className={btn.primary}>
                  Create graphic
                </Link>
                <CaptionButton source={{ type: "match", id }} />
              </div>
              {status !== "HT" && <ActionForm action={createMatchDraft}>
                <input type="hidden" name="match_id" value={id} />
                <input type="hidden" name="kind" value={status === "FT" ? "report" : "preview"} />
                <Submit className={btn.secondary} pendingLabel="Building draft…">
                  {status === "FT" ? "Create match report draft" : "Create match preview draft"}
                </Submit>
              </ActionForm>}
            </Card>
          );
  const events_ = (
          <Card title="Events" id="events" description="Corrections never edit an event: voiding keeps it on record, and the score is recomputed.">
            {events.length === 0 ? (
              <Empty title="No events recorded" />
            ) : (
              <ol className="divide-y divide-line">
                {events.map((e) => (
                  <li key={e.id} className={`flex flex-wrap items-start gap-3 py-2.5 ${e.voided_at ? "opacity-70" : ""}`}>
                    <span className="w-14 shrink-0 font-display text-lg font-bold tabular-nums">
                      {e.minute}
                      {e.minute_extra ? `+${e.minute_extra}` : ""}&apos;
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={`font-bold ${e.voided_at ? "line-through" : ""}`}>
                        {eventLabel(e.type)} · {teamName(e.team_id)}
                        {e.shirt_number != null && ` · #${e.shirt_number}`}
                        {e.related_shirt_number != null && ` → #${e.related_shirt_number}`}
                      </p>
                      <p className="text-xs text-ink-muted">
                        seq {e.seq} · recorded {formatWatDateTime(e.recorded_at)} by {detail.recorders[e.id] ?? "unknown"}
                        {e.client_queued ? " · sent after reconnect" : ""}
                      </p>
                      {e.voided_at && (
                        <p className="mt-0.5 text-xs font-semibold text-loss">
                          <Badge tone="bad">Voided</Badge> {e.void_reason}
                        </p>
                      )}
                      {!e.voided_at && canCorrect && ATTRIBUTABLE.has(e.type) && (
                        <EventPlayerForm
                          matchId={id}
                          eventId={e.id}
                          currentPlayerId={e.player_id}
                          squad={e.team_id === m.home_team_id ? squads.home : squads.away}
                        />
                      )}
                      {!e.voided_at && canCorrect && e.type === "GOAL" && (
                        <EventAssistForm
                          matchId={id}
                          eventId={e.id}
                          currentPlayerId={e.related_player_id}
                          squad={e.team_id === m.home_team_id ? squads.home : squads.away}
                        />
                      )}
                    </div>
                    {!e.voided_at && (
                      <ConfirmAction
                        action={voidEvent}
                        hidden={{ match_id: id, event_id: e.id }}
                        trigger="Void"
                        triggerClass={btn.small}
                        title={`Void ${eventLabel(e.type).toLowerCase()} at ${e.minute}'?`}
                        body="The event stays in the record marked as voided. The score (and standings, if full-time) is recomputed."
                        reason={{ label: "Correction reason", required: true, placeholder: "e.g. Recorded against the wrong team" }}
                        confirmLabel="Void event"
                      />
                    )}
                  </li>
                ))}
              </ol>
            )}
            {canCorrect && (
              <details className="mt-4 rounded-lg border border-line bg-canvas p-3">
                <summary className="cursor-pointer font-bold text-brand-700">Replace a provisional player</summary>
                <p className="mt-2 text-sm text-ink-muted">
                  When a team played with provisional players (e.g. “F8 Player 7”), swap in the real squad member for this match. Their goals and cards move with them; other matches are not changed.
                </p>
                <div className="mt-3">
                  <ReplacePlaceholderForm
                    matchId={id}
                    teams={[
                      { id: m.home_team_id, name: row.home.short_name, squad: squads.home },
                      { id: m.away_team_id, name: row.away.short_name, squad: squads.away },
                    ]}
                  />
                </div>
              </details>
            )}
            {canCorrect ? (
              <details className="mt-4 rounded-lg border border-line bg-canvas p-3">
                <summary className="cursor-pointer font-bold text-brand-700">Add a missing event</summary>
                <div className="mt-3">
                  <AddEventForm
                    matchId={id}
                    eventTypes={eventTypes}
                    home={{ id: m.home_team_id, name: row.home.short_name }}
                    away={{ id: m.away_team_id, name: row.away.short_name }}
                    squads={squads}
                    maxPeriod={m.current_period ?? 1}
                    halfSeconds={m.half_seconds ?? 45 * 60}
                  />
                </div>
              </details>
            ) : (
              <p className="mt-3 text-xs text-ink-muted">Events can be added once the match has started.</p>
            )}
          </Card>
  );
  const history = (
          <Card title="Audit history" description="Every change to this match, newest first.">
            {detail.audit.length === 0 ? (
              <Empty title="No audit entries" />
            ) : (
              <ol className="space-y-2">
                {detail.audit.slice(0, 30).map((a) => (
                  <li key={a.id} className="rounded-lg border border-line p-2.5">
                    <details>
                      <summary className="cursor-pointer text-sm">
                        <span className="font-mono text-xs font-bold">{a.action}</span> · {a.actor ?? "system"} · <span className="text-ink-muted">{formatWatDateTime(a.at)}</span>
                      </summary>
                      <div className="mt-2">
                        <JsonDiff before={a.before} after={a.after} />
                      </div>
                    </details>
                  </li>
                ))}
              </ol>
            )}
            {detail.audit.length > 30 && (
              <Link href={`/admin/audit?match=${id}`} className={`${btn.ghost} mt-2`}>
                See all {detail.audit.length} entries<GoArrow />
              </Link>
            )}
          </Card>
  );
  const recordCheck = record && completion(record, now) && (
            <Card title="Record check" id="record">
              {recordIssues(record, now).length ? (
                <RecordIssueList rows={[{ match: record, issues: recordIssues(record, now) }]} now={now} heading={false} />
              ) : (
                <RecordCompletion match={record} now={now} />
              )}
            </Card>
          );
  const homepage = featuredState.ready && (
            <Card
              title="Homepage countdown"
              id="homepage"
              description="The big banner at the top of the home page, with a countdown to kick-off. One match at a time; it hides itself 4 hours after kick-off."
            >
              {featuredState.featured?.matchId === id ? (
                <>
                  <p className="mb-3 text-sm">
                    <Badge tone="ok">On the homepage</Badge> <span className="font-semibold">{featuredState.featured.kicker}</span>
                  </p>
                  <ActionForm action={setFeaturedMatch} className="flex flex-wrap items-end gap-3">
                    <input type="hidden" name="match_id" value={id} />
                    <Field label="Banner title" className="min-w-56 flex-1">
                      <input name="kicker" maxLength={FEATURED_KICKER_MAX} defaultValue={featuredState.featured.kicker} className={inputCls} />
                    </Field>
                    <Submit className={btn.secondary}>Update title</Submit>
                  </ActionForm>
                  <ActionForm action={setFeaturedMatch} className="mt-3">
                    <input type="hidden" name="off" value="1" />
                    <Submit className={btn.small}>Remove from homepage</Submit>
                  </ActionForm>
                </>
              ) : (
                <ActionForm action={setFeaturedMatch} className="flex flex-wrap items-end gap-3">
                  <input type="hidden" name="match_id" value={id} />
                  <Field label="Banner title" hint="Short line above the teams." className="min-w-56 flex-1">
                    <input
                      name="kicker"
                      maxLength={FEATURED_KICKER_MAX}
                      defaultValue={`${row.competition.name.replace(/\s*\(.*\)\s*$/, "")} — Matchday Countdown`.slice(0, FEATURED_KICKER_MAX)}
                      className={inputCls}
                    />
                  </Field>
                  <Submit className={btn.primary}>{featuredState.featured ? "Feature this match instead" : "Feature on homepage"}</Submit>
                </ActionForm>
              )}
            </Card>
          );
  const audiencePanel = (
          <Card title="Audience" id="audience" description="Private engagement figures for this match page.">
            <AudiencePanel matchId={id} initial={audience} live={LIVE.has(status)} />
          </Card>
  );
  const operatorsCard = (
          <Card title="Operators" id="operators">
            <dl className="mb-3 space-y-1 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Primary</dt>
                <dd className="text-right font-semibold">{primary ? primary.display_name : <Badge tone="bad">Not assigned</Badge>}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Backup</dt>
                <dd className="text-right font-semibold">{backup?.display_name ?? "—"}</dd>
              </div>
              {primary?.prep_completed_at && (
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Prep checks</dt>
                  <dd className="text-right font-semibold">Done {formatWatDateTime(primary.prep_completed_at)}</dd>
                </div>
              )}
            </dl>
            {canAssign ? (
              <>
                {operators.length === 0 ? (
                  <p className="text-sm text-ink-muted">
                    No active operators. <Link href="/admin/staff" className="font-semibold text-brand-fg underline">Invite staff</Link> first.
                  </p>
                ) : (
                  <AssignForm matchId={id} operators={operators} primary={primary?.user_id} backup={backup?.user_id} />
                )}
                {(primary || backup) && (
                  <div className="mt-3">
                    <ConfirmAction
                      action={clearAssignments}
                      hidden={{ match_id: id }}
                      trigger="Remove all operators"
                      triggerClass={btn.small}
                      title="Remove all operators from this match?"
                      body={LIVE.has(status) ? "The match is live. The operator in control will lose access immediately." : undefined}
                      confirmLabel="Remove operators"
                    />
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-ink-muted">Assignments are closed for a {status.toLowerCase()} match.</p>
            )}
            {detail.assignments.some((a) => !a.active) && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-ink-muted">Previous assignments</summary>
                <ul className="mt-1 space-y-0.5 text-xs">
                  {detail.assignments
                    .filter((a) => !a.active)
                    .map((a) => (
                      <li key={a.user_id}>
                        {a.display_name} ({a.role.toLowerCase()}) · removed {formatWatDateTime(a.revoked_at)}
                      </li>
                    ))}
                </ul>
              </details>
            )}
          </Card>
  );
  const statusCard = (
          <Card title="Match status" description="Deliberate, audited status changes. Kick-off, half-time and full-time are controlled by the operator.">
            <div className="flex flex-wrap gap-2">
              {status === "SCHEDULED" && (
                <ConfirmAction
                  action={setMatchOutcome}
                  hidden={{ match_id: id, status: "POSTPONED" }}
                  trigger="Postpone"
                  title="Postpone this match?"
                  body="It can be rescheduled later."
                  reason={{ label: "Reason", required: true, placeholder: "e.g. Waterlogged pitch" }}
                  typeToConfirm="POSTPONED"
                  confirmLabel="Postpone match"
                />
              )}
              {(status === "SCHEDULED" || status === "POSTPONED") && (
                <ConfirmAction
                  action={setMatchOutcome}
                  hidden={{ match_id: id, status: "CANCELLED" }}
                  trigger="Cancel"
                  title="Cancel this match?"
                  body="Cancelled matches cannot be rescheduled or edited."
                  reason={{ label: "Reason", required: true }}
                  typeToConfirm="CANCELLED"
                  confirmLabel="Cancel match"
                />
              )}
              {LIVE.has(status) && (
                <ConfirmAction
                  action={setMatchOutcome}
                  hidden={{ match_id: id, status: "ABANDONED" }}
                  trigger="Abandon"
                  title="Abandon this live match?"
                  body="The clock stops and the operator can no longer record events. This cannot be undone."
                  reason={{ label: "Reason", required: true, placeholder: "e.g. Floodlight failure" }}
                  typeToConfirm="ABANDONED"
                  confirmLabel="Abandon match"
                />
              )}
              {status === "FT" && (
                <ActionForm action={recomputeStandings}>
                  <input type="hidden" name="competition_id" value={row.competition.id} />
                  <Submit className={btn.secondary} pendingLabel="Recomputing…">
                    Recompute standings
                  </Submit>
                </ActionForm>
              )}
              {["CANCELLED", "ABANDONED"].includes(status) && <p className="text-sm text-ink-muted">No further status changes are possible.</p>}
            </div>
            {status === "POSTPONED" && (
              <div className="mt-4 rounded-lg border border-line bg-canvas p-3">
                <h3 className="mb-2 text-sm font-bold">Reschedule</h3>
                <ActionForm action={rescheduleMatch} className="space-y-3">
                  <input type="hidden" name="match_id" value={id} />
                  <Field label="New kick-off (campus time, WAT)">
                    <input type="datetime-local" name="scheduled_at" required className={inputCls} />
                  </Field>
                  <Field label="Note (optional)">
                    <input name="reason" maxLength={300} className={inputCls} />
                  </Field>
                  <Submit className={btn.primary}>Reschedule</Submit>
                </ActionForm>
              </div>
            )}
          </Card>
  );
  const fixture = status === "SCHEDULED" && (
            <Card title="Edit fixture" id="fixture" description="Only scheduled fixtures can be edited.">
              <ActionForm action={updateFixture}>
                <input type="hidden" name="match_id" value={id} />
                <FixtureFields
                  competitions={competitions.filter((c) => c.id === row.competition.id)}
                  teams={teams}
                  venues={venues}
                  lockCompetition
                  initial={{
                    competition_id: row.competition.id,
                    stage_id: row.stage_id,
                    group_id: row.group_id,
                    round_label: row.round_label,
                    home_team_id: row.home_team_id,
                    away_team_id: row.away_team_id,
                    venue_id: row.venue_id,
                    scheduled_at: toWatInput(row.scheduled_at),
                  }}
                />
                <Submit className={`${btn.primary} mt-4`}>Save fixture</Submit>
              </ActionForm>
            </Card>
          );

  const played = ["1H", "HT", "2H", "FT", "ABANDONED"].includes(status);
  const confirmed = [detail.lineups.home, detail.lineups.away].filter((l) => l?.status === "CONFIRMED").length;
  const issues = record ? recordIssues(record, now) : [];
  const overdue = status === "SCHEDULED" && startsIn < -3 * 3600_000;
  const parts: Record<string, Section> = {
    overview: {
      id: "overview",
      label: "Overview",
      content: (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="min-w-0 space-y-4">{state}</div>
          <div className="min-w-0 space-y-4">
            {recordCheck}
            {audiencePanel}
          </div>
        </div>
      ),
    },
    operators: { id: "operators-tab", label: "Operators", note: primary ? undefined : canAssign ? "Not assigned" : undefined, attention: true, content: <div className="max-w-3xl">{operatorsCard}</div> },
    lineups: { id: "lineups-tab", label: "Line-ups", note: `${confirmed}/2`, attention: status === "SCHEDULED" && confirmed < 2 && startsIn < 3 * 3600_000, content: lineups },
    events: {
      id: "events-tab",
      label: played ? "Events & corrections" : "Result & events",
      note: overdue ? "No result" : events.length ? String(events.filter((e) => !e.voided_at).length) : undefined,
      attention: overdue,
      content: (
        <>
          {result}
          {events_}
        </>
      ),
    },
    details: {
      id: "details-tab",
      label: "Details & status",
      content: (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <div className="min-w-0 space-y-4">{fixture || officials}</div>
          <div className="min-w-0 space-y-4">
            {statusCard}
            {fixture && officials}
          </div>
        </div>
      ),
    },
    media: {
      id: "media-tab",
      label: "News & graphics",
      content: (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          {media}
          {homepage}
        </div>
      ),
    },
    history: { id: "history-tab", label: "History", content: history },
  };
  // What the match needs now comes first; nothing is ever removed.
  const order = played ? ["overview", "events", "lineups", "media", "details", "operators", "history"] : ["overview", "operators", "lineups", "details", "events", "media", "history"];

  return (
    <>
      <PageTitle
        title={played ? `${row.home.short_name} ${m.home_score}–${m.away_score} ${row.away.short_name}` : `${row.home.short_name} v ${row.away.short_name}`}
        back={{ href: "/admin/matches", label: "Fixtures" }}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <StatusBadge status={status} />
            <span>
              {row.competition.name}
              {row.round_label ? `, ${row.round_label}` : ""}
            </span>
            <span>{formatWatDateTime(row.scheduled_at)} WAT</span>
            <span>{row.venue?.short_name ?? "Venue to be confirmed"}</span>
          </span>
        }
        actions={
          <>
            <Link href={`/admin/matchday?m=${id}`} className={btn.primary}>
              Matchday checklist
            </Link>
            <Link href={`/admin/matches/${id}/content`} className={btn.secondary}>
              Graphics & captions
            </Link>
            <Menu
              trigger="More"
              triggerClass={btn.secondary}
              items={[
                { href: `/admin/matches/new?from=${id}`, label: "Duplicate this fixture", icon: "calendar" },
                { href: `/matches/${id}`, label: "Public match page", icon: "external", external: true },
                { href: `/admin/competitions/${row.competition.id}`, label: "Competition", icon: "trophy" },
                { href: `/admin/audit?match=${id}`, label: "Full audit trail", icon: "log" },
              ]}
            />
          </>
        }
      />
      {created && <Notice action={<Link href={`/admin/matches/new?competition=${row.competition.id}`} className={btn.small}>Add another fixture</Link>}>Fixture created. Next: choose a primary operator.</Notice>}
      {overdue && <Notice tone="bad" action={<a href="#result" className={btn.small}>Enter result</a>}>This match should be over and has no result.</Notice>}
      {status === "SCHEDULED" && !primary && !overdue && startsIn < 3 * 3600_000 && (
        <Notice tone="bad" action={<a href="#operators" className={btn.small}>Assign operator</a>}>
          {startsIn < 0 ? "Kick-off time has passed" : "Kick-off is soon"} and no primary operator is assigned.
        </Notice>
      )}
      {issues.length > 0 && !overdue && played && <Notice tone="warn" action={<a href="#record" className={btn.small}>See what is missing</a>}>{issues.length === 1 ? "One thing is" : `${issues.length} things are`} missing from this record.</Notice>}
      <Sections label="Match sections" sections={order.map((k) => parts[k])} initial={created ? "operators-tab" : "overview"} />
    </>
  );
}

function LineupSummary({
  side,
  team,
  lineup,
  href,
  scheduled,
}: {
  side: "home" | "away";
  team: string;
  lineup: TeamLineupSummary | null;
  href: string;
  scheduled: boolean;
}) {
  const starters = lineup?.players.filter((p) => p.role === "STARTER").length ?? 0;
  const subs = (lineup?.players.length ?? 0) - starters;
  const captain = lineup?.players.find((p) => p.captain);
  return (
    <div className="rounded-lg border border-line p-3">
      <p className="text-xs font-bold text-ink-muted">{side === "home" ? "Home" : "Away"}</p>
      <p className="flex flex-wrap items-center gap-2 font-bold">
        {team}
        {!lineup ? (
          <Badge tone="bad">Not prepared</Badge>
        ) : lineup.status === "CONFIRMED" ? (
          <Badge tone="ok">Confirmed</Badge>
        ) : (
          <Badge tone="warn">Draft</Badge>
        )}
      </p>
      {lineup && (
        <p className="mt-1 text-sm text-ink-muted">
          {lineup.formation ?? "No formation"} · {starters} starters · {subs} subs{captain ? ` · captain No. ${captain.shirt_number}` : ""}
        </p>
      )}
      {lineup && lineup.problems.length > 0 && scheduled && (
        <ul className="mt-1 list-disc pl-5 text-xs text-warn">
          {lineup.problems.slice(0, 3).map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <Link href={href} className={btn.small}>
          {scheduled ? (lineup ? "Edit line-up" : "Prepare line-up") : "View / correct"}
        </Link>
        {lineup?.status === "CONFIRMED" && (
          <Link href={`${href.replace(/\/lineup\/.*$/, "")}/content?graphic=${side}#graphic`} className={btn.small}>
            Create lineup graphic
          </Link>
        )}
      </div>
    </div>
  );
}

/** Walkover or result without live scoring (admin_record_result). Shown only for scheduled fixtures with no events. */
function ResultEntry({ id, home, away, open }: { id: string; home: string; away: string; open: boolean }) {
  const form = (
    <ActionForm action={recordResult} className="space-y-3">
      <input type="hidden" name="match_id" value={id} />
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-1 text-sm font-bold">Type</legend>
        <label className="flex min-h-11 items-center gap-2 rounded-lg border border-line px-3 text-sm has-checked:border-brand-500 has-checked:bg-brand-50">
          <input type="radio" name="kind" value="RESULT" defaultChecked className="size-4 accent-brand-700" /> Played (scorers later)
        </label>
        <label className="flex min-h-11 items-center gap-2 rounded-lg border border-line px-3 text-sm has-checked:border-brand-500 has-checked:bg-brand-50">
          <input type="radio" name="kind" value="WALKOVER" className="size-4 accent-brand-700" /> Walkover
        </label>
      </fieldset>
      <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
        <Field label={home} hint="Goals">
          <input type="number" name="home_score" min={0} max={50} required inputMode="numeric" className={`${inputCls} text-[16px]`} />
        </Field>
        <Field label={away} hint="Goals">
          <input type="number" name="away_score" min={0} max={50} required inputMode="numeric" className={`${inputCls} text-[16px]`} />
        </Field>
      </div>
      <Field label="Note (required, public)" hint="e.g. “Result from the tournament chairman” or “Walkover: Darul Salam did not show up”.">
        <input name="note" required maxLength={250} className={`${inputCls} text-[16px]`} />
      </Field>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="confirm" required className="mt-0.5 size-4 accent-brand-700" />
        <span>I have checked the score. The match becomes full-time, standings update and followers get the full-time notification.</span>
      </label>
      <Submit className={btn.primary} pendingLabel="Saving result…">
        Save result
      </Submit>
    </ActionForm>
  );
  return (
    <Card
      title="Enter result"
      id="result"
      description="For matches not run on the live console. Played: goals are recorded without a scorer, then name them under Events. Walkover: awarded score, no events. Audited."
    >
      {open ? form : <details><summary className="cursor-pointer font-bold text-brand-700">Kick-off is still ahead — open the form anyway</summary><div className="mt-3">{form}</div></details>}
    </Card>
  );
}
