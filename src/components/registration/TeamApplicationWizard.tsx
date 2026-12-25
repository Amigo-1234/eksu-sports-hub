"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { submitTeamApplication } from "@/app/(public)/register/apply-actions";
import {
  competitionTitle,
  isFacultyOnly,
  KIND_LABEL,
  matricKey,
  POSITIONS,
  type ApplicationInput,
  type ApplicationPlayer,
  type TeamApplicationWindow,
  type TeamKind,
} from "@/lib/registration/application-types";
import { CopyButton } from "./CopyButton";
import { SearchSelect } from "./SearchSelect";
import { VcCupWhatsAppInvite } from "./VcCupWhatsAppInvite";

/*
 * Competition team application (mobile first):
 *   Team → Representative → Squad → Rules → Review → Submitted
 * Answers stay in this browser (localStorage) until submitted, so a refresh
 * or a dropped connection loses nothing ("Save draft and resume later").
 * Nothing is published: the Sports Directorate reviews every application.
 */

/** Faculty-only: the "my faculty is not listed" choice (the faculty is then typed). */
const OTHER = "__other";

const STEPS = ["Team", "Representative", "Squad", "Rules", "Review"] as const;

interface Draft {
  v: 1;
  id: string;
  step: number;
  mode: "existing" | "new" | null;
  /** Faculty-only competitions: the faculty represented (chosen first). */
  faculty?: string;
  teamId: string;
  newTeam: { name: string; kind: TeamKind | ""; faculty_id: string; faculty_name?: string; department_id: string; manager: string; captain: string };
  submitter: { name: string; phone: string; email: string };
  players: ApplicationPlayer[];
  acceptRules: boolean;
}

/** RFC 4122 v4; falls back to getRandomValues on old browsers / plain-http previews. */
const uuid = (): string => {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

const fresh = (): Draft => ({
  v: 1,
  id: uuid(),
  step: 0,
  mode: null,
  teamId: "",
  newTeam: { name: "", kind: "", faculty_id: "", department_id: "", manager: "", captain: "" },
  submitter: { name: "", phone: "", email: "" },
  players: [],
  acceptRules: false,
});

const blankPlayer = (faculty = "", department = ""): ApplicationPlayer => ({
  id: uuid(), full_name: "", matric_number: "", faculty_id: faculty, department_id: department, department_name: "", shirt_number: "", position: "", captain: false,
});

const input = "h-12 w-full rounded-lg border border-line-strong bg-surface px-3 text-[16px] outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-500/30";
const label = "mb-1 block text-sm font-bold";

function Field({ id, text, children, hint, error }: { id: string; text: string; children: React.ReactNode; hint?: string; error?: string }) {
  return (
    <div>
      <label htmlFor={id} className={label}>{text}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
      {error && <p role="alert" className="mt-1 text-sm font-bold text-loss">{error}</p>}
    </div>
  );
}

export function TeamApplicationWizard({ w }: { w: TeamApplicationWindow }) {
  const key = `eksu-application:${w.id}`;
  const [d, setD] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<ApplicationPlayer | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [done, setDone] = useState<{ reference: string; team: string; players: number } | null>(null);
  const [paste, setPaste] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let saved: Draft | null = null;
    try {
      const raw = window.localStorage.getItem(key);
      const parsed = raw ? (JSON.parse(raw) as Draft) : null;
      saved = parsed && parsed.v === 1 && Array.isArray(parsed.players) ? parsed : null;
    } catch {
      saved = null;
    }
    queueMicrotask(() => setD(saved ?? fresh()));
  }, [key]);
  useEffect(() => {
    if (!d || done) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(d));
    } catch {
      // Private mode / storage full: the form still works, it just won't survive a reload.
    }
  }, [d, done, key]);

  const faculties = w.faculties;
  const depsOf = (fac: string) => faculties.find((f) => f.id === fac)?.departments ?? [];
  const teamOptions = useMemo(
    () => w.teams.map((t) => ({ value: t.id, label: t.name, hint: t.applied ? "Already applied" : KIND_LABEL[t.kind].replace(" teams", "") })),
    [w.teams],
  );
  const facultyOnly = isFacultyOnly(w);
  const maxSquad = Math.min(w.max_squad ?? 40, 40);
  const minSquad = w.min_squad ?? 1;

  const dupMatric = useMemo(() => {
    const seen = new Map<string, number>();
    for (const p of d?.players ?? []) if (p.matric_number.trim()) seen.set(matricKey(p.matric_number), (seen.get(matricKey(p.matric_number)) ?? 0) + 1);
    return new Set([...seen].filter(([, n]) => n > 1).map(([k]) => k));
  }, [d?.players]);
  const dupShirt = useMemo(() => {
    const seen = new Map<string, number>();
    for (const p of d?.players ?? []) if (p.shirt_number) seen.set(p.shirt_number, (seen.get(p.shirt_number) ?? 0) + 1);
    return new Set([...seen].filter(([, n]) => n > 1).map(([k]) => k));
  }, [d?.players]);

  if (!d) return <div className="mt-6 h-64 animate-pulse rounded-card bg-subtle" aria-busy="true" aria-label="Loading form" />;

  const update = (patch: Partial<Draft>) => setD((x) => (x ? { ...x, ...patch } : x));
  const team = w.teams.find((t) => t.id === d.teamId);
  const teamName = d.mode === "existing" ? (team?.name ?? "") : d.newTeam.name.trim();
  const typedFaculty = facultyOnly && d.faculty === OTHER;
  const facultyName = typedFaculty ? (d.newTeam.faculty_name ?? "").trim() : (faculties.find((f) => f.id === d.faculty)?.name ?? "");
  const facultyTeams = facultyOnly && d.faculty ? w.teams.filter((t) => t.faculty_id === d.faculty) : [];
  /** Faculty-only: choosing the faculty picks its team (or a new team) and moves every player to it. */
  const chooseFaculty = (f: string) => {
    const existing = f === OTHER ? [] : w.teams.filter((t) => t.faculty_id === f);
    const fid = f === OTHER ? "" : f;
    setD((x) =>
      x
        ? {
            ...x,
            faculty: f,
            mode: existing.length ? "existing" : w.allow_new_teams && f ? "new" : null,
            teamId: existing.length === 1 ? existing[0].id : "",
            newTeam: { ...x.newTeam, kind: "FACULTY", faculty_id: fid, department_id: "" },
            players: x.players.map((p) => (p.faculty_id === fid ? p : { ...p, faculty_id: fid, department_id: "" })),
          }
        : x,
    );
  };
  const step = Math.min(d.step, STEPS.length - 1);

  const goTo = (n: number) => {
    update({ step: n });
    setErrors({});
    setNotice(null);
    setInfo(null);
    requestAnimationFrame(() => {
      heading.current?.focus();
      heading.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  };

  function check(n: number): Record<string, string> {
    const e: Record<string, string> = {};
    if (n === 0) {
      if (facultyOnly && !d!.faculty) e.faculty0 = "Choose the faculty your team represents";
      else if (typedFaculty && facultyName.length < 3) e.facultyName = "Type the name of your faculty";
      else if (typedFaculty && faculties.some((f) => f.name.toLowerCase().replace(/^faculty of\s+/, "") === facultyName.toLowerCase().replace(/^faculty of\s+/, "")))
        e.facultyName = "That faculty is on the list: choose it there";
      else if (facultyOnly && !d!.mode) e.mode = `${facultyName} has no team on EKSU Sports Hub yet and new teams are not being accepted. Contact the Sports Directorate.`;
      else if (!d!.mode) e.mode = "Choose an option";
      if (d!.mode === "existing") {
        if (!d!.teamId) e.team = "Choose your team";
        else if (team?.applied) e.team = `${team.name} has already applied. Use Check registration status instead.`;
      }
      if (d!.mode === "new") {
        const t = d!.newTeam;
        if (t.name.trim().length < 3) e.name = "Enter the team name (at least 3 characters)";
        else if (w.teams.some((x) => x.name.toLowerCase() === t.name.trim().toLowerCase()))
          e.name = "That team is already on EKSU Sports Hub: choose it under Existing team";
        if (!t.kind) e.kind = "Choose the kind of team";
        if ((t.kind === "FACULTY" || t.kind === "DEPARTMENT") && !t.faculty_id && !typedFaculty) e.faculty = "Choose the faculty";
        if (t.kind === "DEPARTMENT" && !t.department_id) e.department = "Choose the department";
      }
    }
    if (n === 1) {
      if (d!.submitter.name.trim().length < 2) e.rep = "Enter your full name";
      if (d!.submitter.phone.replace(/\D/g, "").length < 10) e.phone = "Enter a phone number we can reach you on";
      if (d!.submitter.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d!.submitter.email.trim())) e.email = "Check the email address, or leave it empty";
    }
    if (n === 2) {
      if (d!.players.length < minSquad) e.squad = `Add at least ${minSquad} player${minSquad === 1 ? "" : "s"}`;
      if (d!.players.length > maxSquad) e.squad = `A squad can have at most ${maxSquad} players`;
      if (dupMatric.size) e.squad = "The same matriculation number appears twice";
      if (dupShirt.size) e.squad = "Two players have the same jersey number";
      if (d!.players.filter((p) => p.captain).length > 1) e.squad = "Choose only one captain";
      if (d!.players.some((p) => playerProblem(p))) e.squad = "Some players are missing details (tap Edit)";
    }
    if (n === 3 && w.rules && !d!.acceptRules) e.rules = "Tick the box to confirm you have read and accept the rules";
    return e;
  }

  function playerProblem(p: ApplicationPlayer): string | null {
    if (p.full_name.trim().length < 2) return "Full name";
    if (matricKey(p.matric_number).length < 3) return "Matriculation number";
    if (!p.faculty_id && !typedFaculty) return "Faculty";
    if (depsOf(p.faculty_id).length > 0 ? !p.department_id : (p.department_name ?? "").trim().length < 2) return "Department";
    if (facultyOnly && d!.faculty && !typedFaculty && p.faculty_id !== d!.faculty) return `Faculty (must be ${facultyName})`;
    const n = Number(p.shirt_number);
    if (!Number.isInteger(n) || n < 1 || n > 99) return "Jersey number (1–99)";
    if (!p.position) return "Position";
    return null;
  }

  const next = () => {
    const e = check(step);
    setErrors(e);
    if (Object.keys(e).length === 0) goTo(step + 1);
  };

  async function submit() {
    for (let i = 0; i < 4; i++) {
      const e = check(i);
      if (Object.keys(e).length) {
        setErrors(e);
        goTo(i);
        setErrors(e);
        return;
      }
    }
    setBusy(true);
    setNotice(null);
    const payload: ApplicationInput = {
      id: d!.id,
      window_id: w.id,
      team_id: d!.mode === "existing" ? d!.teamId : null,
      new_team:
        d!.mode === "new"
          ? { ...d!.newTeam, kind: d!.newTeam.kind as TeamKind, faculty_name: typedFaculty ? facultyName : "", faculty_id: typedFaculty ? "" : d!.newTeam.faculty_id }
          : null,
      rules_id: w.rules?.id ?? null,
      accept_rules: d!.acceptRules,
      submitter: d!.submitter,
      players: d!.players,
    };
    const r = await submitTeamApplication(payload).catch(() => ({ ok: false as const, error: "You're offline. Your answers are saved: try again when connected." }));
    setBusy(false);
    if (!r.ok) {
      setNotice(r.error);
      return;
    }
    setDone({ reference: r.reference, team: r.team, players: r.players });
    try {
      window.localStorage.removeItem(key);
    } catch {}
    requestAnimationFrame(() => heading.current?.focus());
  }

  if (done) {
    return (
      <section aria-labelledby="done-h" className="mt-4 rounded-card border-[3px] border-win bg-surface p-5 text-center">
        <h2 id="done-h" ref={heading} tabIndex={-1} className="font-display text-2xl font-extrabold uppercase outline-none">
          Registration submitted successfully
        </h2>
        <p className="mx-auto mt-2 max-w-md text-[15px] text-ink-muted">
          Your team registration has been received and is currently under review. You will be notified once your application has been reviewed.
        </p>
        <p className="mt-4 text-xs font-bold tracking-widest text-ink-faint uppercase">Status</p>
        <p className="font-display text-xl font-extrabold text-warn uppercase">Under review</p>
        <div className="mx-auto mt-4 max-w-xs rounded-xl border border-line bg-subtle p-3">
          <p className="text-xs font-bold tracking-widest text-ink-faint uppercase">Your reference</p>
          <p className="mt-1 font-display text-2xl font-extrabold tracking-wider select-all">{done.reference}</p>
          <div className="mt-2 flex justify-center"><CopyButton text={done.reference} /></div>
        </div>
        <p className="mt-3 text-sm text-ink-muted">
          {done.team} · {done.players} player{done.players === 1 ? "" : "s"} · {w.competition.name}
        </p>
        <p className="mt-2 text-xs text-ink-faint">Keep this reference. You need it, with the phone number you gave, to check your status.</p>
        {/vc cup/i.test(w.competition.short_name) && (
          <div className="mx-auto mt-4 max-w-xl text-left">
            <VcCupWhatsAppInvite />
          </div>
        )}
        <Link href="/register/status" className="mt-4 inline-flex h-12 items-center rounded-xl bg-brand-700 px-5 font-bold text-white">
          Check registration status
        </Link>
      </section>
    );
  }

  const setPlayer = (p: ApplicationPlayer) =>
    update({ players: d.players.some((x) => x.id === p.id) ? d.players.map((x) => (x.id === p.id ? p : x)) : [...d.players, p] });
  const defaultFaculty = facultyOnly ? (typedFaculty ? "" : (d.faculty ?? "")) : d.mode === "new" ? d.newTeam.faculty_id : (team?.faculty_id ?? "");
  const defaultDept = d.mode === "new" && d.newTeam.kind === "DEPARTMENT" ? d.newTeam.department_id : "";

  function importPasted(text: string) {
    // One player per line: "Full name, Matric number, Jersey[, Position][, Department]"
    const rows = text.split(/\r?\n/).map((l) => l.split(/[,\t;]/).map((c) => c.trim())).filter((c) => c[0]);
    const room = maxSquad - d!.players.length;
    const added = rows.slice(0, room).map((c) => ({
      ...blankPlayer(defaultFaculty, defaultDept),
      full_name: c[0] ?? "",
      matric_number: c[1] ?? "",
      shirt_number: (c[2] ?? "").replace(/\D/g, "").slice(0, 2),
      position: POSITIONS.some(([v]) => v === (c[3] ?? "").toUpperCase()) ? (c[3] ?? "").toUpperCase() : "",
      department_name: (c[4] ?? "").slice(0, 80),
    }));
    update({ players: [...d!.players, ...added] });
    setPaste(null);
    setInfo(`${added.length} player${added.length === 1 ? "" : "s"} added. Tap Edit to check each one's details.${rows.length > room ? ` ${rows.length - room} skipped (squad full).` : ""}`);
  }

  return (
    <div className="mt-4">
      <ol className="mb-4 flex gap-1" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1">
            <button
              type="button"
              onClick={() => i < step && goTo(i)}
              disabled={i >= step}
              aria-current={i === step ? "step" : undefined}
              className={`block h-1.5 w-full rounded-full ${i <= step ? "bg-brand-700" : "bg-subtle"}`}
            >
              <span className="sr-only">{`Step ${i + 1}: ${s}${i < step ? " (done, go back)" : ""}`}</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="text-xs font-bold tracking-wide text-ink-muted uppercase">Step {step + 1} of {STEPS.length}</p>
      <h2 ref={heading} tabIndex={-1} className="font-display text-2xl font-extrabold uppercase outline-none">{STEPS[step]}</h2>

      <div className="mt-4 space-y-4">
        {step === 0 && facultyOnly && (
          <div className="space-y-4">
            <Field id="fac0" text="Which faculty does your team represent?" hint="Only faculty teams can enter. Departments do not enter separately." error={errors.faculty0}>
              <select id="fac0" className={input} value={d.faculty ?? ""} onChange={(e) => chooseFaculty(e.target.value)}>
                <option value="">Choose your faculty…</option>
                {faculties.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
                {w.allow_new_teams && <option value={OTHER}>My faculty is not listed…</option>}
              </select>
            </Field>
            {typedFaculty && (
              <Field id="fac-name" text="Name of your faculty" hint="The Sports Directorate checks it and adds it to the list." error={errors.facultyName}>
                <input
                  id="fac-name"
                  className={input}
                  maxLength={80}
                  placeholder="e.g. Faculty of …"
                  value={d.newTeam.faculty_name ?? ""}
                  onChange={(e) => update({ newTeam: { ...d.newTeam, faculty_name: e.target.value } })}
                />
              </Field>
            )}
            {d.faculty && facultyTeams.length > 0 && (
              <fieldset>
                <legend className={label}>{facultyName}&apos;s team on EKSU Sports Hub</legend>
                <div className="grid gap-2">
                  {facultyTeams.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={d.teamId === t.id}
                      disabled={t.applied}
                      onClick={() => update({ mode: "existing", teamId: t.id })}
                      className={`flex min-h-14 items-center justify-between gap-3 rounded-xl border-2 px-4 text-left font-bold disabled:opacity-60 ${d.teamId === t.id ? "border-brand-700 bg-brand-50" : "border-line-strong bg-surface"}`}
                    >
                      <span>{t.name}</span>
                      <span className="text-xs font-semibold text-ink-muted">{t.applied ? "Already applied" : d.teamId === t.id ? "Selected" : "Select"}</span>
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-ink-muted">
                  Apply only if you are authorised to represent this team. The Sports Directorate checks every application.
                  {facultyTeams.every((t) => t.applied) && " This faculty has already applied: check that application's status instead."}
                </p>
                {errors.team && <p role="alert" className="mt-1 text-sm font-bold text-loss">{errors.team}</p>}
              </fieldset>
            )}
            {d.faculty && facultyTeams.length === 0 && d.mode === "new" && (
              <div className="space-y-4 rounded-card border border-line bg-surface p-4">
                <p className="text-sm text-ink-muted">{facultyName || "Your faculty"} has no team on EKSU Sports Hub yet. Register it here: it stays private until the Sports Directorate approves it.</p>
                <Field id="nt-name" text="Team name" error={errors.name}>
                  <input id="nt-name" className={input} maxLength={60} value={d.newTeam.name} onChange={(e) => update({ newTeam: { ...d.newTeam, name: e.target.value } })} />
                </Field>
                <Field id="nt-mgr" text="Coach or team manager (optional)">
                  <input id="nt-mgr" className={input} maxLength={80} value={d.newTeam.manager} onChange={(e) => update({ newTeam: { ...d.newTeam, manager: e.target.value } })} />
                </Field>
                <p className="text-xs text-ink-muted">Team logo: send it to the Sports Directorate; it is added once the team is approved.</p>
              </div>
            )}
            {errors.mode && <p role="alert" className="text-sm font-bold text-loss">{errors.mode}</p>}
          </div>
        )}

        {step === 0 && !facultyOnly && (
          <>
            <fieldset>
              <legend className={label}>Is your team already registered on EKSU Sports Hub?</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {([["existing", "Yes — choose my team"], ...(w.allow_new_teams ? [["new", "No — register a new team"]] : [])] as [Draft["mode"], string][]).map(([v, t]) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={d.mode === v}
                    onClick={() => update({ mode: v })}
                    className={`min-h-14 rounded-xl border-2 px-4 text-left font-bold ${d.mode === v ? "border-brand-700 bg-brand-50" : "border-line-strong bg-surface"}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {errors.mode && <p role="alert" className="mt-1 text-sm font-bold text-loss">{errors.mode}</p>}
              <p className="mt-2 text-xs text-ink-muted">Open to: {w.eligible_kinds.map((k) => KIND_LABEL[k]).join(", ")}.</p>
            </fieldset>
            {d.mode === "existing" && (
              <SearchSelect id="team" label="Your team" options={teamOptions} value={d.teamId} onChange={(v) => update({ teamId: v })} placeholder="Type the team name…" error={errors.team} required />
            )}
            {d.mode === "new" && (
              <div className="space-y-4 rounded-card border border-line bg-surface p-4">
                <p className="text-sm text-ink-muted">New teams stay private until the Sports Directorate approves them.</p>
                <Field id="nt-name" text="Team name" error={errors.name}>
                  <input id="nt-name" className={input} maxLength={60} value={d.newTeam.name} onChange={(e) => update({ newTeam: { ...d.newTeam, name: e.target.value } })} />
                </Field>
                <Field id="nt-kind" text="Kind of team" error={errors.kind}>
                  <select id="nt-kind" className={input} value={d.newTeam.kind} onChange={(e) => update({ newTeam: { ...d.newTeam, kind: e.target.value as TeamKind } })}>
                    <option value="">Choose…</option>
                    {w.eligible_kinds.map((k) => (
                      <option key={k} value={k}>{KIND_LABEL[k].replace(" teams", " team")}</option>
                    ))}
                  </select>
                </Field>
                {(d.newTeam.kind === "FACULTY" || d.newTeam.kind === "DEPARTMENT") && (
                  <Field id="nt-fac" text="Faculty" error={errors.faculty}>
                    <select id="nt-fac" className={input} value={d.newTeam.faculty_id} onChange={(e) => update({ newTeam: { ...d.newTeam, faculty_id: e.target.value, department_id: "" } })}>
                      <option value="">Choose…</option>
                      {faculties.map((f) => (
                        <option key={f.id} value={f.id}>{f.name}</option>
                      ))}
                    </select>
                  </Field>
                )}
                {d.newTeam.kind === "DEPARTMENT" && (
                  <Field id="nt-dep" text="Department" error={errors.department}>
                    <select id="nt-dep" className={input} value={d.newTeam.department_id} onChange={(e) => update({ newTeam: { ...d.newTeam, department_id: e.target.value } })}>
                      <option value="">Choose…</option>
                      {depsOf(d.newTeam.faculty_id).map((x) => (
                        <option key={x.id} value={x.id}>{x.name}</option>
                      ))}
                    </select>
                  </Field>
                )}
                <Field id="nt-mgr" text="Coach or team manager (optional)">
                  <input id="nt-mgr" className={input} maxLength={80} value={d.newTeam.manager} onChange={(e) => update({ newTeam: { ...d.newTeam, manager: e.target.value } })} />
                </Field>
              </div>
            )}
          </>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <p className="text-sm text-ink-muted">The captain or team representative the Sports Directorate should contact about this application.</p>
            <Field id="rep" text="Your full name" error={errors.rep}>
              <input id="rep" className={input} autoComplete="name" maxLength={80} value={d.submitter.name} onChange={(e) => update({ submitter: { ...d.submitter, name: e.target.value } })} />
            </Field>
            <Field id="phone" text="Phone number" hint="Used with your reference to check the status. Never shown publicly." error={errors.phone}>
              <input id="phone" className={input} type="tel" inputMode="tel" autoComplete="tel" maxLength={20} value={d.submitter.phone} onChange={(e) => update({ submitter: { ...d.submitter, phone: e.target.value } })} />
            </Field>
            <Field id="email" text="Email (optional)" error={errors.email}>
              <input id="email" className={input} type="email" autoComplete="email" maxLength={120} value={d.submitter.email} onChange={(e) => update({ submitter: { ...d.submitter, email: e.target.value } })} />
            </Field>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl bg-subtle px-3 py-2 text-sm font-bold">
              <span>Squad</span>
              <span className={d.players.length < minSquad || d.players.length > maxSquad ? "text-warn" : "text-win"}>
                {d.players.length}
                {w.max_squad ? ` / ${maxSquad}` : ""} players{w.min_squad ? ` (min ${minSquad})` : ""}
              </span>
            </div>
            {facultyOnly && facultyName && (
              <p className="text-sm text-ink-muted">Every player must be a student of {facultyName}. The Sports Directorate verifies each player.</p>
            )}
            {errors.squad && <p role="alert" className="text-sm font-bold text-loss">{errors.squad}</p>}
            {d.players.length > 0 && (
              <ul className="divide-y divide-line rounded-card border border-line bg-surface">
                {d.players.map((p) => {
                  const problem = playerProblem(p);
                  const dup = dupMatric.has(matricKey(p.matric_number)) || dupShirt.has(p.shirt_number);
                  return (
                    <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ink font-display font-extrabold text-surface tabular-nums">{p.shirt_number || "?"}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">
                          {p.full_name || "New player"}
                          {p.captain && <span className="ml-1.5 rounded bg-ink px-1 text-[10px] font-black text-surface">C</span>}
                        </span>
                        <span className={`block truncate text-xs ${problem || dup ? "font-bold text-loss" : "text-ink-muted"}`}>
                          {problem ? `Missing: ${problem}` : dup ? (dupShirt.has(p.shirt_number) ? "Jersey number used twice" : "Matric number used twice") : p.matric_number}
                        </span>
                      </span>
                      <button type="button" onClick={() => setEditing(p)} className="h-10 rounded-lg border border-line-strong px-3 text-sm font-bold">Edit</button>
                      <button
                        type="button"
                        onClick={() => update({ players: d.players.filter((x) => x.id !== p.id) })}
                        aria-label={`Remove ${p.full_name || "player"}`}
                        className="h-10 rounded-lg px-2 text-sm font-bold text-loss"
                      >
                        Remove
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {d.players.length < maxSquad && (
              <div className="grid gap-2 sm:grid-cols-2">
                <button type="button" onClick={() => setEditing(blankPlayer(defaultFaculty, defaultDept))} className="h-14 rounded-xl bg-ink text-base font-extrabold text-surface">
                  + Add player
                </button>
                <button type="button" onClick={() => setPaste("")} className="h-14 rounded-xl border-2 border-line-strong text-sm font-bold">
                  Paste a list
                </button>
              </div>
            )}
            {paste !== null && (
              <div className="rounded-card border border-line bg-surface p-3">
                <label htmlFor="paste" className={label}>One player per line: Full name, Matric number, Jersey, Position (optional)</label>
                <textarea id="paste" rows={6} value={paste} onChange={(e) => setPaste(e.target.value)} className={`${input} h-auto py-2`} placeholder={"Ade Bola, EKSU/21/1234, 9, ST\nTunde Ojo, EKSU/22/2345, 1, GK"} />
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => importPasted(paste)} className="h-11 rounded-lg bg-brand-700 px-4 text-sm font-bold text-white">Add these players</button>
                  <button type="button" onClick={() => setPaste(null)} className="h-11 rounded-lg px-4 text-sm font-bold text-ink-muted">Cancel</button>
                </div>
              </div>
            )}
            {editing && (
              <PlayerEditor
                key={editing.id}
                initial={editing}
                faculties={faculties}
                lockFaculty={facultyOnly ? d.faculty : undefined}
                lockFacultyName={typedFaculty ? facultyName : undefined}
                onSave={(p) => {
                  setPlayer(p);
                  if (p.captain) setD((x) => (x ? { ...x, players: x.players.map((y) => (y.id === p.id ? y : { ...y, captain: false })) } : x));
                  setEditing(null);
                }}
                onCancel={() => setEditing(null)}
                takenShirts={d.players.filter((x) => x.id !== editing.id).map((x) => x.shirt_number)}
                takenMatrics={d.players.filter((x) => x.id !== editing.id).map((x) => matricKey(x.matric_number))}
              />
            )}
            <p className="text-xs text-ink-faint">
              Matriculation numbers are used only by the Sports Directorate to verify players. They are never shown on the website.
            </p>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            {w.rules ? (
              <>
                <article className="max-h-[50vh] overflow-y-auto rounded-card border border-line bg-surface p-4 text-[15px] leading-relaxed whitespace-pre-line">
                  <p className="mb-2 text-xs font-bold tracking-wide text-ink-faint uppercase">Official rules · version {w.rules.version}</p>
                  {w.rules.body}
                </article>
                <label className="flex items-start gap-3 rounded-xl border-2 border-line-strong p-3">
                  <input type="checkbox" className="mt-1 size-5" checked={d.acceptRules} onChange={(e) => update({ acceptRules: e.target.checked })} />
                  <span className="text-sm font-semibold">I have read the {w.competition.name} rules (version {w.rules.version}) and our team accepts them.</span>
                </label>
                {errors.rules && <p role="alert" className="text-sm font-bold text-loss">{errors.rules}</p>}
              </>
            ) : (
              <p className="rounded-card border border-dashed border-line-strong p-4 text-sm text-ink-muted">
                Official competition rules awaiting publication. You can still apply; the Sports Directorate will share the rules with registered teams.
              </p>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3">
            {(
              [
                ["Competition", competitionTitle(w.competition), null],
                ...(facultyOnly ? ([["Faculty", facultyName, 0]] as [string, string, number][]) : []),
                ["Team", `${teamName}${d.mode === "new" ? " (new team, pending approval)" : ""}`, 0],
                ["Representative", `${d.submitter.name} · ${d.submitter.phone}${d.submitter.email ? ` · ${d.submitter.email}` : ""}`, 1],
                ["Squad", `${d.players.length} player${d.players.length === 1 ? "" : "s"}`, 2],
                ["Rules", w.rules ? (d.acceptRules ? `Accepted (version ${w.rules.version})` : "Not accepted") : "Awaiting publication", 3],
              ] as [string, string, number | null][]
            ).map(([k, v, s]) => (
              <div key={k} className="flex items-start justify-between gap-3 rounded-xl border border-line bg-surface p-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold tracking-wide text-ink-faint uppercase">{k}</p>
                  <p className="font-semibold break-words">{v}</p>
                </div>
                {s !== null && (
                  <button type="button" onClick={() => goTo(s)} className="h-9 shrink-0 rounded-lg border border-line-strong px-3 text-sm font-bold">Edit</button>
                )}
              </div>
            ))}
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface text-sm">
              {d.players.map((p) => (
                <li key={p.id} className="flex gap-3 px-3 py-2">
                  <span className="w-7 font-display font-extrabold tabular-nums">{p.shirt_number}</span>
                  <span className="min-w-0 flex-1 truncate">{p.full_name}{p.captain ? " (C)" : ""}</span>
                  <span className="text-ink-muted">{POSITIONS.find(([v]) => v === p.position)?.[1] ?? ""}</span>
                </li>
              ))}
            </ul>
            {w.fee_note && <p className="rounded-xl bg-subtle p-3 text-sm">{w.fee_note}</p>}
          </div>
        )}
      </div>

      {info && <p role="status" className="mt-4 rounded-lg border border-line bg-subtle px-3 py-2 text-sm font-semibold">{info}</p>}
      {notice && <p role="alert" className="mt-4 rounded-lg border-2 border-live bg-live-soft px-3 py-2 text-sm font-bold text-live">{notice}</p>}

      <div hidden={editing !== null} className="sticky bottom-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom))] z-30 -mx-3 mt-6 flex gap-2 border-t border-line bg-canvas/95 px-3 py-3 backdrop-blur sm:mx-0 sm:px-0 lg:bottom-0">
        {step > 0 && (
          <button type="button" onClick={() => goTo(step - 1)} className="h-14 rounded-xl border-2 border-line-strong px-5 font-bold">Back</button>
        )}
        {step < STEPS.length - 1 ? (
          <button type="button" onClick={next} className="h-14 flex-1 rounded-xl bg-brand-700 text-lg font-extrabold text-white">Continue</button>
        ) : (
          <button type="button" onClick={submit} disabled={busy} className="h-14 flex-1 rounded-xl bg-win text-lg font-extrabold text-white disabled:opacity-60">
            {busy ? "Submitting…" : "Submit application"}
          </button>
        )}
      </div>
      <p className="mt-2 text-center text-xs text-ink-faint">Your answers are saved on this device: you can close the page and finish later.</p>
    </div>
  );
}

function PlayerEditor({
  initial,
  faculties,
  lockFaculty,
  lockFacultyName,
  onSave,
  onCancel,
  takenShirts,
  takenMatrics,
}: {
  initial: ApplicationPlayer;
  faculties: TeamApplicationWindow["faculties"];
  lockFaculty?: string;
  /** Typed faculty (not on the list): players have no faculty id. */
  lockFacultyName?: string;
  onSave: (p: ApplicationPlayer) => void;
  onCancel: () => void;
  takenShirts: string[];
  takenMatrics: string[];
}) {
  const [p, setP] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const deps = faculties.find((f) => f.id === p.faculty_id)?.departments ?? [];
  const save = () => {
    const n = Number(p.shirt_number);
    if (p.full_name.trim().length < 2) return setErr("Enter the player's full name");
    if (matricKey(p.matric_number).length < 3) return setErr("Enter the matriculation number");
    if (takenMatrics.includes(matricKey(p.matric_number))) return setErr("This matriculation number is already in the squad");
    if (!p.faculty_id && !lockFacultyName) return setErr("Choose the faculty");
    if (deps.length > 0 ? !p.department_id : (p.department_name ?? "").trim().length < 2) return setErr(deps.length > 0 ? "Choose the department" : "Enter the department");
    if (!Number.isInteger(n) || n < 1 || n > 99) return setErr("Jersey number must be 1–99");
    if (takenShirts.includes(String(n))) return setErr(`Jersey ${n} is already taken in this squad`);
    if (!p.position) return setErr("Choose the playing position");
    onSave({ ...p, shirt_number: String(n), full_name: p.full_name.trim().replace(/\s+/g, " "), matric_number: p.matric_number.trim(), department_name: (p.department_name ?? "").trim() });
  };
  return (
    <div className="space-y-3 rounded-card border-2 border-brand-600 bg-surface p-4" role="group" aria-label="Player details">
      <Field id="pl-name" text="Full name">
        <input id="pl-name" className={input} autoFocus maxLength={80} value={p.full_name} onChange={(e) => setP({ ...p, full_name: e.target.value })} />
      </Field>
      <Field id="pl-matric" text="Matriculation number">
        <input id="pl-matric" className={input} maxLength={40} autoCapitalize="characters" value={p.matric_number} onChange={(e) => setP({ ...p, matric_number: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="pl-shirt" text="Jersey no.">
          <input id="pl-shirt" className={input} inputMode="numeric" maxLength={2} value={p.shirt_number} onChange={(e) => setP({ ...p, shirt_number: e.target.value.replace(/\D/g, "") })} />
        </Field>
        <Field id="pl-pos" text="Position">
          <select id="pl-pos" className={input} value={p.position} onChange={(e) => setP({ ...p, position: e.target.value })}>
            <option value="">Choose…</option>
            {POSITIONS.map(([v, t]) => (
              <option key={v} value={v}>{t}</option>
            ))}
          </select>
        </Field>
      </div>
      {lockFaculty ? (
        <p className="text-sm">
          <span className="font-bold">Faculty:</span> {lockFacultyName ?? faculties.find((f) => f.id === lockFaculty)?.name}
        </p>
      ) : (
      <Field id="pl-fac" text="Faculty">
        <select id="pl-fac" className={input} value={p.faculty_id} onChange={(e) => setP({ ...p, faculty_id: e.target.value, department_id: "" })}>
          <option value="">Choose…</option>
          {faculties.map((f) => (
            <option key={f.id} value={f.id}>{f.name}</option>
          ))}
        </select>
      </Field>
      )}
      {deps.length === 0 && (
        <Field id="pl-dep" text="Department" hint="For identification only.">
          <input id="pl-dep" className={input} maxLength={80} value={p.department_name ?? ""} onChange={(e) => setP({ ...p, department_name: e.target.value })} />
        </Field>
      )}
      {deps.length > 0 && (
        <Field id="pl-dep" text="Department">
          <select id="pl-dep" className={input} value={p.department_id} onChange={(e) => setP({ ...p, department_id: e.target.value })}>
            <option value="">Choose…</option>
            {deps.map((x) => (
              <option key={x.id} value={x.id}>{x.name}</option>
            ))}
          </select>
        </Field>
      )}
      <label className="flex items-center gap-3 text-sm font-semibold">
        <input type="checkbox" className="size-5" checked={p.captain} onChange={(e) => setP({ ...p, captain: e.target.checked })} />
        Team captain
      </label>
      {err && <p role="alert" className="text-sm font-bold text-loss">{err}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={save} className="h-12 flex-1 rounded-xl bg-brand-700 font-extrabold text-white">Save player</button>
        <button type="button" onClick={onCancel} className="h-12 rounded-xl border border-line-strong px-4 font-bold">Cancel</button>
      </div>
    </div>
  );
}
