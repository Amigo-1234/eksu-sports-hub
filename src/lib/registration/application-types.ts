/** Shapes shared by the registration portal (server) and the application wizard (browser). */
export type TeamKind = "FACULTY" | "DEPARTMENT" | "OTHER";
export type Phase = "open" | "soon" | "closed";

export interface PortalWindow {
  id: string;
  slug: string;
  title: string;
  opens_at: string;
  closes_at: string | null;
  phase: Phase;
  application_mode: boolean;
  allow_player: boolean;
  allow_team: boolean;
  eligible_kinds: TeamKind[];
  allow_new_teams: boolean;
  min_squad: number | null;
  max_squad: number | null;
  fee_note: string;
  show_participants: boolean;
  has_rules: boolean;
  competition: { id: string; name: string; short_name: string };
  season: { id: string; name: string };
}

export interface PublishedRules {
  id: string;
  version: number;
  body: string;
  published_at: string;
}

export interface TeamApplicationWindow {
  id: string;
  slug: string;
  title: string;
  opens_at: string;
  closes_at: string | null;
  phase: Phase;
  instructions: string;
  eligible_kinds: TeamKind[];
  allow_new_teams: boolean;
  min_squad: number | null;
  max_squad: number | null;
  require_documents: boolean;
  fee_note: string;
  show_participants: boolean;
  competition: { id: string; name: string; short_name: string; category: string };
  season: { id: string; name: string };
  rules: PublishedRules | null;
  teams: { id: string; name: string; short_name: string; code: string; kind: TeamKind; color: string; faculty_id: string | null; applied: boolean }[];
  participants: { id: string; name: string }[];
  faculties: { id: string; name: string; code: string; departments: { id: string; name: string }[] }[];
}

export const KIND_LABEL: Record<TeamKind, string> = { FACULTY: "Faculty teams", DEPARTMENT: "Departmental teams", OTHER: "Other teams (clubs, hostels…)" };

export const POSITIONS = [
  ["GK", "Goalkeeper"], ["CB", "Centre-back"], ["LB", "Left-back"], ["RB", "Right-back"], ["DM", "Defensive mid"],
  ["CM", "Central mid"], ["AM", "Attacking mid"], ["LW", "Left wing"], ["RW", "Right wing"], ["ST", "Striker"],
] as const;

export interface ApplicationPlayer {
  id: string;
  full_name: string;
  matric_number: string;
  faculty_id: string;
  department_id: string;
  /** Typed department when the faculty has no department list (identification only). */
  department_name?: string;
  shirt_number: string;
  position: string;
  captain: boolean;
}

export interface ApplicationInput {
  id: string;
  window_id: string;
  team_id: string | null;
  new_team: { name: string; kind: TeamKind; faculty_id: string; faculty_name?: string; department_id: string; manager: string; captain: string } | null;
  rules_id: string | null;
  accept_rules: boolean;
  submitter: { name: string; phone: string; email: string };
  players: ApplicationPlayer[];
}

export type ApplicationResult =
  | { ok: true; reference: string; team: string; players: number; competition: string }
  | { ok: false; error: string };

/** Faculty-only competitions (e.g. the VC Cup): applicants pick their faculty first. */
export const isFacultyOnly = (w: Pick<TeamApplicationWindow, "eligible_kinds">) => w.eligible_kinds.length === 1 && w.eligible_kinds[0] === "FACULTY";

/** "EKSU Inter-Faculty Football Championship — VC Cup": the full name plus the short name when it adds something. */
export function competitionTitle(c: { name: string; short_name: string }): string {
  return c.short_name && !c.name.toLowerCase().includes(c.short_name.toLowerCase()) ? `${c.name} — ${c.short_name}` : c.name;
}

/** Matric numbers compared the way the database does ("csc / 22 / 1" = "CSC/22/1"). */
export const matricKey = (s: string) => s.toUpperCase().replace(/\s+/g, "");
