/** Plain wording for audit records. The stored code never changes and is still shown on the Audit log. */
const ACTIONS: Record<string, string> = {
  FIXTURE_CREATED: "Added a fixture", FIXTURE_UPDATED: "Changed a fixture", MATCH_RESCHEDULED: "Moved a match", MATCH_POSTPONED: "Postponed a match",
  MATCH_CANCELLED: "Cancelled a match", MATCH_ABANDONED: "Abandoned a match", MATCH_STARTED: "Started a match", MATCH_FINALISED: "Finished a match",
  MATCH_OUTCOME_SET: "Set a match outcome", PERIOD_STARTED: "Started a half", PERIOD_ENDED: "Ended a half", STOPPAGE_SET: "Set added time", PAUSED: "Paused the clock", RESUMED: "Resumed the clock",
  EVENT_RECORDED: "Recorded a match event", EVENT_VOIDED: "Cancelled a match event", ADMIN_EVENT_ADDED: "Added a missing event", ADMIN_EVENT_VOIDED: "Corrected a match event",
  EVENT_PLAYER_ASSIGNED: "Named the player on an event", STAT_RECORDED: "Recorded a match statistic", OPERATORS_ASSIGNED: "Assigned operators", OPERATOR_TAKEOVER: "Took over a match",
  LINEUP_CONFIRMED: "Confirmed a line-up", LINEUP_CORRECTED: "Corrected a line-up", LINEUP_REOPENED: "Reopened a line-up",
  LINEUP_REQUIREMENT_OVERRIDDEN: "Allowed a start without line-ups", LINEUP_OVERRIDE_CLEARED: "Required line-ups again",
  PLAYER_REGISTERED: "Registered a player", PLAYER_UPDATED: "Changed a player", SCREENING_OPENED: "Opened a screening", SCREENING_CLEARED: "Cleared a screening",
  SCREENING_REJECTED: "Rejected a screening", SCREENING_SUSPENDED: "Suspended a player", SQUAD_PLAYER_ADDED: "Added a player to a squad",
  SQUAD_PLAYER_UPDATED: "Changed a squad player", SQUAD_PLAYER_DEACTIVATED: "Removed a player from a squad", PLACEHOLDERS_PREPARED: "Prepared provisional players",
  STANDINGS_RECOMPUTED: "Recomputed standings", MATCH_DURATION_CHANGED: "Changed match length", SPECIAL_RULES_CHANGED: "Changed special rules",
  ROLE_GRANTED: "Gave a role", ROLE_REVOKED: "Removed a role", MEDIA_PUBLISHED: "Published a media post", REGISTRATION_SUBMITTED: "Received a registration",
  REGISTRATION_WINDOW_OPENED: "Opened registration", REGISTRATION_WINDOW_CLOSED: "Closed registration", REGISTRATION_WINDOW_CREATED: "Created a registration window", REGISTRATION_WINDOW_SETTINGS: "Changed registration settings",
};
const THINGS: Record<string, string> = {
  match: "a match", match_event: "a match event", match_lineup: "a line-up", player: "a player", player_screening: "a screening", squad_player: "a squad player",
  competitions: "a competition", competition: "a competition", competition_entries: "a competition entry", competition_stages: "a stage", competition_groups: "a group",
  teams: "a team", team: "a team", squads: "a squad", news_posts: "a news story", announcement_cards: "an announcement card", faculties: "a faculty", departments: "a department",
  venues: "a venue", seasons: "a season", profile: "a staff account", operator_applications: "an operator application", operator_practice_links: "a practice link",
  fan_comments: "a fan comment", site_settings: "a site setting", media_item: "a media post", registration: "a registration", registration_window: "a registration window",
};
const VERBS: Record<string, string> = { ADMIN_INSERT: "Added", ADMIN_UPDATE: "Changed", ADMIN_DELETE: "Deleted" };
const sentence = (code: string) => code.charAt(0) + code.slice(1).toLowerCase().replace(/_/g, " ");

export const thingWords = (entity: string): string => THINGS[entity] ?? entity.replace(/_/g, " ");
/** Menu wording: "News story", "Match event". */
export const thingLabel = (entity: string): string => {
  const w = thingWords(entity).replace(/^an? /, "");
  return w.charAt(0).toUpperCase() + w.slice(1);
};
export function actionWords(action: string, entity: string): string {
  const verb = VERBS[action];
  return verb ? `${verb} ${thingWords(entity)}` : (ACTIONS[action] ?? sentence(action));
}
/** Menu wording for an action on its own. */
export const actionLabel = (action: string): string => (VERBS[action] ? `${VERBS[action]} a record` : (ACTIONS[action] ?? sentence(action)));

const FIELDS: Record<string, string> = {
  scheduled_at: "Kick-off", round_label: "Round", venue_id: "Venue", home_team_id: "Home team", away_team_id: "Away team", status_note: "Note", home_score: "Home score", away_score: "Away score",
  display_name: "Name", short_name: "Short name", shirt_number: "Shirt number", is_captain: "Captain", published_at: "Published", competition_id: "Competition", stage_id: "Stage", group_id: "Group",
  team_id: "Team", player_id: "Player", season_id: "Season", faculty_id: "Faculty", department_id: "Department",
};
export const fieldWords = (key: string): string => FIELDS[key] ?? sentence(key.toUpperCase());

/** Where the changed record lives, when it has a page. */
export function recordHref(entity: string, id: string | null, matchId: string | null): string | null {
  if (matchId) return `/admin/matches/${matchId}`;
  if (!id) return null;
  const base: Record<string, string> = {
    match: "matches", player: "players", teams: "teams", team: "teams", competitions: "competitions", competition: "competitions", news_posts: "news",
    announcement_cards: "announcements", profile: "staff", operator_applications: "applications", media_item: "media", registration: "registrations",
  };
  return base[entity] ? `/admin/${base[entity]}/${id}` : null;
}

export interface ActivityRow {
  id: string;
  at: string;
  action: string;
  entity: string;
  entityId: string | null;
  matchId: string | null;
  match: string | null;
  actor: string | null;
}
export interface Activity {
  id: string;
  at: string;
  text: string;
  about: string | null;
  href: string | null;
  actor: string | null;
  times: number;
}
/** The same person doing the same thing in a row (adding 20 squad players) becomes one line. */
export function summariseActivity(rows: ActivityRow[], max: number): Activity[] {
  const out: (Activity & { key: string })[] = [];
  for (const r of rows) {
    const key = `${r.actor}|${r.action}|${r.entity}|${r.matchId}`;
    const last = out[out.length - 1];
    if (last?.key === key) {
      last.times += 1;
      // Several records: no single one to open.
      if (!r.matchId) last.href = null;
      continue;
    }
    if (out.length === max) break;
    const gone = r.action === "ADMIN_DELETE";
    out.push({ key, id: r.id, at: r.at, text: actionWords(r.action, r.entity), about: r.match, href: gone ? null : recordHref(r.entity, r.entityId, r.matchId), actor: r.actor, times: 1 });
  }
  return out.map((a) => ({ id: a.id, at: a.at, text: a.text, about: a.about, href: a.href, actor: a.actor, times: a.times }));
}
